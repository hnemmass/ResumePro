import { parseEnv } from "@/lib/env";
import { type PaidStatus, paidStatus } from "./access";

type Account = { id: string; email: string; emailVerified: boolean };

/**
 * The addresses in `TAILOR_EMAILS` always count as paying, with no row and no
 * end, so the owner never loses access to their own site.
 */
export function listedAsPaying({ email }: { email: string }): boolean {
  const listed = (parseEnv(process.env).TAILOR_EMAILS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return listed.includes(email.trim().toLowerCase());
}

/**
 * Whether the person may use what the paid plan gives: tailoring, and job
 * analyses beyond the free one. Daily limits and fair use still apply.
 */
export async function hasPaidPlan(user: Account): Promise<boolean> {
  if (!user.emailVerified) return false;
  if (listedAsPaying(user)) return true;
  return (await paidStatus(user.id)).paid;
}

/** What the account and upgrade screens show, decided as `hasPaidPlan` does. */
export async function planOf(
  user: Account,
): Promise<{ paid: boolean; listed: boolean; status: PaidStatus }> {
  if (!user.emailVerified) return { paid: false, listed: false, status: { paid: false } };
  const listed = listedAsPaying(user);
  const status = await paidStatus(user.id);
  return { paid: listed || status.paid, listed, status };
}
