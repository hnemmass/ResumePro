import { freeAnalysisUsed } from "@/lib/db/free-analysis";
import { mayTailor } from "@/lib/tailoring/access";

type Account = { id: string; email: string; emailVerified: boolean };

/** "free" is one analysis still to come; "used" is none. */
export type AnalysisAllowance = "paid" | "free" | "used";

export async function analysisAllowance(
  user: Account,
): Promise<AnalysisAllowance> {
  if (mayTailor(user)) return "paid";
  return (await freeAnalysisUsed(user.id)) ? "used" : "free";
}
