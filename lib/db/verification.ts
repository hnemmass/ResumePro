import { db } from "./client";
import { requireId } from "./require-id";

/** Prisma passes `_` and `%` to LIKE, where they match other characters. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

/**
 * Sign-in link rows are not tied to a user; the address is inside their JSON.
 * Matches it as a whole JSON string, however it was typed.
 */
export function holdsEmail(email: string) {
  const pair = `"email":${JSON.stringify(requireId("email", email))}`;
  return {
    value: { contains: escapeLike(pair), mode: "insensitive" as const },
  };
}

export function countPendingLinks(email: string): Promise<number> {
  return db.verification.count({
    where: { ...holdsEmail(email), expiresAt: { gt: new Date() } },
  });
}

/** Removes one unused sign-in link, found by its token's hash. */
export async function deleteLink(tokenHash: string): Promise<void> {
  await db.verification.deleteMany({
    where: { identifier: `magic-link:${requireId("tokenHash", tokenHash)}` },
  });
}
