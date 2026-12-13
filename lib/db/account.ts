import { db } from "./client";
import { profileSaveKey } from "./rate-limit";
import { requireId } from "./require-id";
import { holdsEmail } from "./verification";

/**
 * Removes the user; the database cascades to everything they own. Unused
 * sign-in links are not tied to the user row but do hold the email address.
 */
export async function deleteUser(userId: string): Promise<void> {
  const id = requireId("userId", userId);

  await db.$transaction(async (tx) => {
    const { email } = await tx.user.delete({
      where: { id },
      select: { email: true },
    });
    await tx.verification.deleteMany({ where: holdsEmail(email) });
    await tx.rateLimit.deleteMany({ where: { key: profileSaveKey(id) } });
  });
}
