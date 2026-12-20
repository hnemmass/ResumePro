import type { ApplicationStatus } from "@/lib/generated/prisma/enums";
import type { Analysis } from "@/lib/job/schema";
import { db } from "./client";
import { spendFreeAnalysis } from "./free-analysis";
import { requireId } from "./require-id";

const LIST_LIMIT = 100;

export async function listJobs(userId: string) {
  const jobs = await db.job.findMany({
    where: { userId: requireId("userId", userId) },
    orderBy: { createdAt: "desc" },
    take: LIST_LIMIT,
    // The list shows no post, and a hundred of them are heavy.
    select: {
      id: true,
      title: true,
      company: true,
      status: true,
      createdAt: true,
      // One downloaded version is enough to say so.
      tailoredResumes: { where: { exportedAt: { not: null } }, select: { id: true }, take: 1 },
    },
  });
  // The newest version of each, as Review opens it, with what is left to decide.
  const newest = await db.tailoredResume.findMany({
    where: { jobId: { in: jobs.map(({ id }) => id) } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    distinct: ["jobId"],
    select: {
      jobId: true,
      _count: { select: { changes: { where: { decision: "PENDING" } } } },
    },
  });
  const left = new Map(newest.map(({ jobId, _count }) => [jobId, _count.changes]));

  return jobs.map(({ tailoredResumes, ...job }) => ({
    ...job,
    downloaded: tailoredResumes.length > 0,
    /** Null for a job never tailored. */
    left: left.get(job.id) ?? null,
  }));
}

/** False, changing nothing, for a job that is missing or someone else's. */
export async function setJobStatus(
  userId: string,
  jobId: string,
  status: ApplicationStatus,
): Promise<boolean> {
  const { count } = await db.job.updateMany({
    where: {
      id: requireId("jobId", jobId),
      userId: requireId("userId", userId),
    },
    data: { status },
  });
  return count === 1;
}

/** Returns null both for a missing job and for someone else's. */
export async function getJob(userId: string, jobId: string) {
  return db.job.findFirst({
    where: {
      id: requireId("jobId", jobId),
      userId: requireId("userId", userId),
    },
  });
}

type NewJob = {
  title: string;
  company: string;
  postText: string;
  analysis: Analysis;
};

/** `usesFreeAnalysis` is false for someone not held to the one free analysis. */
type Allowance = { usesFreeAnalysis: boolean };

/** Throws `FreeAnalysisUsedError`, saving nothing, when it is already used. */
export async function createJob(
  userId: string,
  job: NewJob,
  { usesFreeAnalysis }: Allowance,
): Promise<string> {
  const owner = requireId("userId", userId);

  // Together, so it is spent only on an analysis that was saved.
  return db.$transaction(async (tx) => {
    if (usesFreeAnalysis) await spendFreeAnalysis(tx, owner);
    const { id } = await tx.job.create({
      data: { ...job, userId: owner },
      select: { id: true },
    });
    return id;
  });
}

/**
 * Changes and spends nothing for a job that is missing or someone else's.
 * Throws `FreeAnalysisUsedError`, changing nothing, when it is already used.
 */
export async function saveAnalysis(
  userId: string,
  jobId: string,
  analysis: Analysis,
  { usesFreeAnalysis }: Allowance,
): Promise<void> {
  const where = {
    id: requireId("jobId", jobId),
    userId: requireId("userId", userId),
  };

  await db.$transaction(async (tx) => {
    const { count } = await tx.job.updateMany({ where, data: { analysis } });
    if (count === 1 && usesFreeAnalysis) await spendFreeAnalysis(tx, userId);
  });
}

/**
 * Marks one requirement as met by a profile line its owner just added. Saves
 * only over the analysis the caller read, so a newer "Analyse again" is kept.
 * Returns false, changing nothing, when the job or that analysis is gone.
 */
export async function linkRequirement(
  userId: string,
  jobId: string,
  read: Analysis,
  requirementId: string,
  sourceId: string,
): Promise<boolean> {
  if (!read.requirements.some(({ id }) => id === requirementId)) return false;

  const requirements = read.requirements.map((claim) =>
    claim.id === requirementId
      ? { ...claim, status: "met" as const, sourceIds: [sourceId] }
      : claim,
  );
  const { count } = await db.job.updateMany({
    where: {
      id: requireId("jobId", jobId),
      userId: requireId("userId", userId),
      analysis: { equals: read },
    },
    data: { analysis: { ...read, requirements } },
  });
  return count === 1;
}
