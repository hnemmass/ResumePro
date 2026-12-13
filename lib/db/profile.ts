import { Prisma } from "@/lib/generated/prisma/client";
import type { Writer } from "@/lib/profile/autosave";
import { profileSchema, type Profile } from "@/lib/profile/schema";
import { db } from "./client";
import { requireId } from "./require-id";

export type StoredProfile = { data: Profile; updatedAt: Date };

export type SaveResult =
  | { status: "saved"; updatedAt: Date }
  | { status: "conflict" };

const UNIQUE_VIOLATION = "P2002";

/** Throws on unreadable data: a blank in its place would be saved over it. */
export async function getProfile(userId: string): Promise<StoredProfile | null> {
  const row = await db.profile.findUnique({
    where: { userId: requireId("userId", userId) },
  });
  if (!row) return null;

  return { data: profileSchema.parse(row.data), updatedAt: row.updatedAt };
}

export async function hasProfile(userId: string): Promise<boolean> {
  const row = await db.profile.findUnique({
    where: { userId: requireId("userId", userId) },
    select: { userId: true },
  });
  return row !== null;
}

const stamp = (writer?: Writer) => ({
  writerId: writer?.id ?? null,
  writerSeq: writer?.seq ?? null,
});

/** The last save was this editor's own, and older than this one. */
const ownEarlierSave = (writer?: Writer) =>
  writer ? [{ writerId: writer.id, writerSeq: { lt: writer.seq } }] : [];

async function replaceProfile(
  userId: string,
  data: Profile,
  expected: Date | null,
  writer?: Writer,
): Promise<SaveResult> {
  // Later than the last one even within a millisecond, so no version repeats.
  const updatedAt = new Date(Math.max(Date.now(), (expected?.getTime() ?? 0) + 1));
  const unchanged = expected ? [{ updatedAt: expected }] : [];
  const { count } = await db.profile.updateMany({
    where: { userId, OR: [...unchanged, ...ownEarlierSave(writer)] },
    data: { data, updatedAt, ...stamp(writer) },
  });

  return count === 1 ? { status: "saved", updatedAt } : { status: "conflict" };
}

async function createProfile(
  userId: string,
  data: Profile,
  writer?: Writer,
): Promise<SaveResult> {
  try {
    const { updatedAt } = await db.profile.create({
      data: { userId, data, ...stamp(writer) },
    });
    return { status: "saved", updatedAt };
  } catch (error) {
    const exists =
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === UNIQUE_VIOLATION;
    // It may exist because this editor's first save lost its reply.
    if (exists) return replaceProfile(userId, data, null, writer);
    throw error;
  }
}

/**
 * Saves only over the version the caller started from, or over the caller's own
 * earlier save, so an older tab cannot undo a newer one. Pass `null` when there
 * was no profile yet.
 */
export async function saveProfile(
  userId: string,
  data: Profile,
  expected: Date | null,
  writer?: Writer,
): Promise<SaveResult> {
  const id = requireId("userId", userId);

  return expected === null
    ? createProfile(id, data, writer)
    : replaceProfile(id, data, expected, writer);
}
