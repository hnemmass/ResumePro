import { db } from "./client";
import { requireId } from "./require-id";

const LIST_LIMIT = 100;

export async function listJobs(userId: string) {
  return db.job.findMany({
    where: { userId: requireId("userId", userId) },
    orderBy: { createdAt: "desc" },
    take: LIST_LIMIT,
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
