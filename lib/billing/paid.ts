import { onList, parseEnv } from "@/lib/env";
import { type PaidStatus, paidStatus } from "./access";

type Account = { id: string; email: string; emailVerified: boolean };

/**
 * The addresses in `TAILOR_EMAILS` always count as paying, with no row and no
 * end, so the owner never loses access to their own site.
 */
export function listedAsPaying({ email }: { email: string }): boolean {
  return onList(parseEnv(process.env).TAILOR_EMAILS, email);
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

export type Plan = { paid: boolean; listed: boolean; status: PaidStatus };

/** From a status already read, decided as `hasPaidPlan` does. */
export function planFrom(
  user: Pick<Account, "email" | "emailVerified">,
  status: PaidStatus,
): Plan {
  if (!user.emailVerified) return { paid: false, listed: false, status: { paid: false } };
  const listed = listedAsPaying(user);
  return { paid: listed || status.paid, listed, status };
}

/** What the account and upgrade screens show. */
export async function planOf(user: Account): Promise<Plan> {
  if (!user.emailVerified) return planFrom(user, { paid: false });
  return planFrom(user, await paidStatus(user.id));
}
