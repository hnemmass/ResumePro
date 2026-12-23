/**
 * Run daily by the `cron` service (scripts/daily-cleanup.mjs), so a scrambled address is not kept for long after the
 * limit stops needing it, even when nobody imports or deletes an account. Also
 * erases free-analysis records after 24 months, expired sessions and old request
 * counts.
 */

import { createHash, timingSafeEqual } from "node:crypto";
import { eraseExpiredSignInRecords } from "@/lib/db/account";
import { eraseExpiredFreeAnalyses } from "@/lib/db/free-analysis";
import { eraseExpiredQuotaKeys } from "@/lib/db/usage";
import { parseEnv } from "@/lib/env";

const digest = (value: string) => createHash("sha256").update(value).digest();

/** The cron service sends the secret this way. Compared without leaking its length. */
function isFromCron(request: Request): boolean {
  const secret = parseEnv(process.env).CRON_SECRET;
  const sent = request.headers.get("authorization");
  if (!secret || !sent) return false;
  return timingSafeEqual(digest(sent), digest(`Bearer ${secret}`));
}

const answer = (success: boolean, status: number) =>
  Response.json({ success }, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request): Promise<Response> {
  if (!isFromCron(request)) return answer(false, 401);
  // Each runs even when another fails.
  const results = await Promise.all([
    eraseExpiredQuotaKeys(),
    eraseExpiredFreeAnalyses(),
    eraseExpiredSignInRecords(),
  ]);
  const erased = results.every(Boolean);
  return answer(erased, erased ? 200 : 500);
}
