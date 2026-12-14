import type { Analysis } from "@/lib/job/schema";
import { db } from "./client";
import { requireId } from "./require-id";

const LIST_LIMIT = 100;

export async function listJobs(userId: string) {
  return db.job.findMany({
    where: { userId: requireId("userId", userId) },
    orderBy: { createdAt: "desc" },
    take: LIST_LIMIT,
    // The list shows no post, and a hundred of them are heavy.
    select: { id: true, title: true, company: true, createdAt: true },
  });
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

export async function createJob(userId: string, job: NewJob): Promise<string> {
  const { id } = await db.job.create({
    data: { ...job, userId: requireId("userId", userId) },
    select: { id: true },
  });
  return id;
}

/** Changes nothing for a job that is missing or someone else's. */
export async function saveAnalysis(
  userId: string,
  jobId: string,
  analysis: Analysis,
): Promise<void> {
  await db.job.updateMany({
    where: {
      id: requireId("jobId", jobId),
      userId: requireId("userId", userId),
    },
    data: { analysis },
  });
}
