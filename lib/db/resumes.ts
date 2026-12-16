import type { Profile } from "@/lib/profile/schema";
import type { ProposedChange } from "@/lib/tailoring/changes";
import {
  tailoringReplySchema,
  type TailoringReply,
} from "@/lib/tailoring/schema";
import { db } from "./client";
import { requireId } from "./require-id";

/** Ownership runs through the job, which holds the userId. */
export async function getTailoredResume(userId: string, resumeId: string) {
  return db.tailoredResume.findFirst({
    where: {
      id: requireId("resumeId", resumeId),
      job: { userId: requireId("userId", userId) },
    },
    include: { changes: { orderBy: { position: "asc" } } },
  });
}

/** The job's newest version, or null, also for someone else's job. */
export async function getLatestTailoredResume(userId: string, jobId: string) {
  return db.tailoredResume.findFirst({
    where: {
      jobId: requireId("jobId", jobId),
      job: { userId: requireId("userId", userId) },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: { changes: { orderBy: { position: "asc" } } },
  });
}

type NewTailoredResume = {
  /** The profile as it was tailored. The base profile is never written here. */
  snapshot: Profile;
  result: TailoringReply;
  model: string;
  changes: ProposedChange[];
};

/**
 * Returns null, writing nothing, for a job that is missing or someone else's.
 */
export async function createTailoredResume(
  userId: string,
  jobId: string,
  { snapshot, result, model, changes }: NewTailoredResume,
): Promise<string | null> {
  const job = await db.job.findFirst({
    where: {
      id: requireId("jobId", jobId),
      userId: requireId("userId", userId),
    },
    select: { id: true },
  });
  if (!job) return null;

  const { id } = await db.tailoredResume.create({
    data: {
      jobId: job.id,
      profileSnapshot: snapshot,
      // The model's own words, which may not be storable as they are.
      result: tailoringReplySchema.parse(result),
      model,
      changes: {
        create: changes.map((change, position) => ({ ...change, position })),
      },
    },
    select: { id: true },
  });
  return id;
}
