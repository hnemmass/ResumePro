import { log } from "@/lib/log";
import { db } from "./client";
import {
  jobAnalysisKey,
  profileImportKey,
  profileSaveKey,
  tailoringKey,
  tailoringRunKey,
} from "./rate-limit";
import { requireId } from "./require-id";
import { eraseExpiredQuotaKeys } from "./usage";
import { holdsEmail } from "./verification";

/**
 * Removes the user; the database cascades to everything they own, but keeps
 * the usage rows with no user on them. Unused sign-in links are not tied to
 * the user row but do hold the email address.
 */
export async function deleteUser(userId: string): Promise<void> {
  const id = requireId("userId", userId);

  await db.$transaction(async (tx) => {
    const { email } = await tx.user.delete({
      where: { id },
      select: { email: true },
    });
    await tx.verification.deleteMany({ where: holdsEmail(email) });
    const keys = [
      profileSaveKey(id),
      profileImportKey(id),
      jobAnalysisKey(id),
      tailoringKey(id),
      tailoringRunKey(id),
    ];
    await tx.rateLimit.deleteMany({ where: { key: { in: keys } } });
  });
  await eraseExpiredQuotaKeys();
}

/** Longer than any window a request is counted over. */
const COUNT_KEPT_MS = 24 * 60 * 60 * 1000;

/**
 * Erases expired sessions and old request counts, both of which hold IP
 * addresses and are otherwise left behind. Never throws: what it misses, the
 * next run takes. False when it failed.
 */
export async function eraseExpiredSignInRecords(): Promise<boolean> {
  try {
    const now = Date.now();
    await db.session.deleteMany({ where: { expiresAt: { lt: new Date(now) } } });
    await db.rateLimit.deleteMany({
      where: { lastRequest: { lt: BigInt(now - COUNT_KEPT_MS) } },
    });
    return true;
  } catch (error) {
    const cause = error instanceof Error ? error.name : "unknown";
    log.error("expired sign-in records not erased", { cause });
    return false;
  }
}
