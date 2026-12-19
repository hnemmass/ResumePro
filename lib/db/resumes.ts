import type { ChangeDecision } from "@/lib/generated/prisma/enums";
import type { Requirement } from "@/lib/job/schema";
import type { Writer } from "@/lib/profile/autosave";
import type { Profile } from "@/lib/profile/schema";
import type { ProposedChange } from "@/lib/tailoring/changes";
import {
  tailoringReplySchema,
  type TailoringReply,
} from "@/lib/tailoring/schema";
import type { Edits } from "@/lib/tailoring/edits";
import { db } from "./client";
import type { SaveResult } from "./profile";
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

/** Records that a PDF of this version was built. */
export async function markExported(userId: string, resumeId: string): Promise<void> {
  await db.tailoredResume.updateMany({
    where: {
      id: requireId("resumeId", resumeId),
      job: { userId: requireId("userId", userId) },
    },
    data: { exportedAt: new Date() },
  });
}

/** Accepts, rejects or undoes. False for a change that is not this person's. */
export async function setChangeDecision(
  userId: string,
  changeId: string,
  decision: ChangeDecision,
): Promise<boolean> {
  const { count } = await db.change.updateMany({
    where: {
      id: requireId("changeId", changeId),
      tailoredResume: { job: { userId: requireId("userId", userId) } },
    },
    data: { decision },
  });
  return count === 1;
}

/**
 * Accepts those listed that are still pending: the screen lists what it showed
 * as undecided. A flagged change is accepted only by itself, and a rejection
 * stays. Returns how many were accepted.
 */
export async function acceptAllChanges(
  userId: string,
  resumeId: string,
  changeIds: string[],
): Promise<number> {
  const { count } = await db.change.updateMany({
    where: {
      tailoredResumeId: requireId("resumeId", resumeId),
      tailoredResume: { job: { userId: requireId("userId", userId) } },
      id: { in: changeIds },
      decision: "PENDING",
      flag: null,
    },
    data: { decision: "ACCEPTED" },
  });
  return count;
}

/** Each change's saved decision. Empty for a version that is not theirs. */
export async function getChangeDecisions(userId: string, resumeId: string) {
  const changes = await db.change.findMany({
    where: {
      tailoredResumeId: requireId("resumeId", resumeId),
      tailoredResume: { job: { userId: requireId("userId", userId) } },
    },
    select: { id: true, decision: true },
  });
  return Object.fromEntries(changes.map(({ id, decision }) => [id, decision]));
}

/**
 * Saves the person's edits to one version. A conflict, writing nothing, when
 * something newer is stored, or the version is missing or someone else's.
 */
export async function saveResumeEdits(
  userId: string,
  resumeId: string,
  edits: Edits,
  expected: Date | null,
  writer: Writer,
): Promise<SaveResult> {
  // Later than the last one even within a millisecond, so no version repeats.
  const editsAt = new Date(Math.max(Date.now(), (expected?.getTime() ?? 0) + 1));
  const { count } = await db.tailoredResume.updateMany({
    where: {
      id: requireId("resumeId", resumeId),
      job: { userId: requireId("userId", userId) },
      // Unchanged since it was loaded, or this editor's own earlier save.
      OR: [
        { editsAt: expected },
        { editsWriterId: writer.id, editsWriterSeq: { lt: writer.seq } },
      ],
    },
    data: { edits, editsAt, editsWriterId: writer.id, editsWriterSeq: writer.seq },
  });

  return count === 1
    ? { status: "saved", updatedAt: editsAt }
    : { status: "conflict" };
}

type NewTailoredResume = {
  /** The profile as it was tailored. The base profile is never written here. */
  snapshot: Profile;
  result: TailoringReply;
  model: string;
  changes: ProposedChange[];
  /** What the job asked for, kept so a later analysis moves no score. */
  requirements: Requirement[];
  shownIds: string[];
};

/**
 * Returns null, writing nothing, for a job that is missing or someone else's.
 */
export async function createTailoredResume(
  userId: string,
  jobId: string,
  {
    snapshot,
    result,
    model,
    changes,
    requirements,
    shownIds,
  }: NewTailoredResume,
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
      requirements,
      shownIds,
      changes: {
        create: changes.map((change, position) => ({ ...change, position })),
      },
    },
    select: { id: true },
  });
  return id;
}
