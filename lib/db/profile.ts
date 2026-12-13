import { Prisma } from "@/lib/generated/prisma/client";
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

async function createProfile(userId: string, data: Profile): Promise<SaveResult> {
  try {
    const { updatedAt } = await db.profile.create({ data: { userId, data } });
    return { status: "saved", updatedAt };
  } catch (error) {
    const exists =
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === UNIQUE_VIOLATION;
    if (exists) return { status: "conflict" };
    throw error;
  }
}

/**
 * Saves only over the version the caller started from, so an older tab cannot
 * undo a newer one. Pass `null` when there was no profile yet.
 */
export async function saveProfile(
  userId: string,
  data: Profile,
  expected: Date | null,
): Promise<SaveResult> {
  const id = requireId("userId", userId);
  if (expected === null) return createProfile(id, data);

  // Later than the last one even within a millisecond, so no version repeats.
  const updatedAt = new Date(Math.max(Date.now(), expected.getTime() + 1));
  const { count } = await db.profile.updateMany({
    where: { userId: id, updatedAt: expected },
    data: { data, updatedAt },
  });

  return count === 1 ? { status: "saved", updatedAt } : { status: "conflict" };
}
