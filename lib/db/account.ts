import { db } from "./client";
import {
  jobAnalysisKey,
  profileImportKey,
  profileSaveKey,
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
    ];
    await tx.rateLimit.deleteMany({ where: { key: { in: keys } } });
  });
  await eraseExpiredQuotaKeys();
}
