import type { ApplicationStatus } from "@/lib/generated/prisma/enums";
import { type Analysis, analysisSchema } from "@/lib/job/schema";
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
  return jobs.map(({ tailoredResumes, ...job }) => ({
    ...job,
    downloaded: tailoredResumes.length > 0,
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
 * Marks one requirement as met by a profile line its owner just added.
 * Returns false, changing nothing, for a job or requirement that isn't there.
 */
export async function linkRequirement(
  userId: string,
  jobId: string,
  requirementId: string,
  sourceId: string,
): Promise<boolean> {
  const job = await getJob(userId, jobId);
  const analysis = analysisSchema.safeParse(job?.analysis);
  if (!job || !analysis.success) return false;
  if (!analysis.data.requirements.some(({ id }) => id === requirementId)) return false;

  const requirements = analysis.data.requirements.map((claim) =>
    claim.id === requirementId
      ? { ...claim, status: "met" as const, sourceIds: [sourceId] }
      : claim,
  );
  const { count } = await db.job.updateMany({
    where: { id: job.id, userId: job.userId },
    data: { analysis: { ...analysis.data, requirements } },
  });
  return count === 1;
}
