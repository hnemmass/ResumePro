import { z } from "zod";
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

/** How the library starts the name of a sign-in link's row. */
const LINK_PREFIX = "magic-link:";

/** Other rows in this table also hold text a caller chose, so only links count. */
export function countPendingLinks(email: string): Promise<number> {
  return db.verification.count({
    where: {
      ...holdsEmail(email),
      identifier: { startsWith: LINK_PREFIX },
      expiresAt: { gt: new Date() },
    },
  });
}

/** How the library names the row for a token. */
const linkIdentifier = (tokenHash: string) =>
  `${LINK_PREFIX}${requireId("tokenHash", tokenHash)}`;

const linkValue = z.object({ email: z.string() });

/** The address in one unused, unexpired sign-in link. */
export async function findLinkEmail(tokenHash: string): Promise<string | null> {
  const row = await db.verification.findFirst({
    where: {
      identifier: linkIdentifier(tokenHash),
      expiresAt: { gt: new Date() },
    },
    select: { value: true },
  });
  if (!row) return null;

  try {
    return linkValue.parse(JSON.parse(row.value)).email;
  } catch {
    // A row we cannot read is treated as no link; verifying rejects it too.
    return null;
  }
}

/** Removes one unused sign-in link, found by its token's hash. */
export async function deleteLink(tokenHash: string): Promise<void> {
  await db.verification.deleteMany({
    where: { identifier: linkIdentifier(tokenHash) },
  });
}
