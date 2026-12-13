import { createHash } from "node:crypto";
import { findLinkEmail } from "@/lib/db/verification";

/** How sign-in tokens are stored, so a database leak gives away no links. */
export const hashLinkToken = (token: string) =>
  createHash("sha256").update(token).digest("base64url");

/**
 * The address an unused link signs in, or null. Reading it does not use the
 * link up. Whoever holds the token can already sign in as that address.
 */
export function pendingLinkEmail(token: string): Promise<string | null> {
  return findLinkEmail(hashLinkToken(token));
}
