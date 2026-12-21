import { fileURLToPath } from "node:url";

/**
 * Does on the server what Vercel's cron did (vercel.json): calls the daily
 * cleanup once a day at 03:00 UTC. Runs as the `cron` service in
 * deploy/compose.yml, with the same image as the app.
 */

const RUN_AT_HOUR_UTC = 3;
const DAY_MS = 24 * 60 * 60 * 1000;
/** A failed call is tried again this much later, a few times, then left for tomorrow. */
const RETRY_MS = 5 * 60 * 1000;
const RETRIES = 3;

/**
 * Milliseconds from `now` to the next `hourUtc`:00 UTC, never zero.
 * @param {number} now
 * @param {number} hourUtc
 */
export function msUntilNext(now, hourUtc = RUN_AT_HOUR_UTC) {
  const today = new Date(now);
  today.setUTCHours(hourUtc, 0, 0, 0);
  const next = today.getTime() > now ? today.getTime() : today.getTime() + DAY_MS;
  return next - now;
}

/**
 * Calls the cleanup once and says whether it worked. Never throws.
 * @param {{ url: string, secret: string, fetchImpl?: typeof fetch }} options
 */
export async function runCleanup({ url, secret, fetchImpl = fetch }) {
  try {
    const response = await fetchImpl(url, {
      headers: { authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(60_000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const url = process.env.CLEANUP_URL;
  const secret = process.env.CRON_SECRET?.trim();
  if (!url || !secret) throw new Error("CLEANUP_URL and CRON_SECRET must be set");

  // `--once`: one call now, for a check after deploying.
  if (process.argv.includes("--once")) {
    const ok = await runCleanup({ url, secret });
    console.log(`[cleanup] ${ok ? "done" : "failed"}`);
    process.exit(ok ? 0 : 1);
  }

  for (;;) {
    await sleep(msUntilNext(Date.now()));
    for (let attempt = 0; attempt <= RETRIES; attempt += 1) {
      if (attempt > 0) await sleep(RETRY_MS);
      const ok = await runCleanup({ url, secret });
      console.log(`[cleanup] ${new Date().toISOString()} ${ok ? "done" : "failed"}`);
      if (ok) break;
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.on("SIGTERM", () => process.exit(0));
  await main();
}
