import { createHmac } from "node:crypto";
import type { TokenUsage } from "@/lib/ai/pricing";
import { parseEnv } from "@/lib/env";
import type { Prisma } from "@/lib/generated/prisma/client";
import { log } from "@/lib/log";
import { db } from "./client";
import { requireId } from "./require-id";

export type UsagePurpose = "import" | "analysis" | "tailoring" | "fact_check";

/** `max` is for one person and `appMax` for everyone together, per window. */
export type UsageLimit = { max: number; appMax: number; windowMs: number };

/** "limit" is this person's own; "busy" is the whole app's. */
export type LimitReached = "limit" | "busy";

/** How long the scrambled address is kept: as long as the longest window. */
const KEY_LIFETIME_MS = 24 * 60 * 60 * 1000;
/** The share of the app's limit at which it is worth a look. */
const NEAR_APP_LIMIT = 0.8;

type Reservation = {
  userId: string;
  purpose: UsagePurpose;
  model: string;
  limit: UsageLimit;
};

const GMAIL_DOMAINS = ["gmail.com", "googlemail.com"];

/** Capitals and a `+tag` reach the same inbox, and at Gmail so do dots. */
export function inboxOf(email: string): string {
  const [name, domain] = email.trim().toLowerCase().split("@");
  const untagged = name.split("+")[0];
  return GMAIL_DOMAINS.includes(domain)
    ? `${untagged.replaceAll(".", "")}@gmail.com`
    : `${untagged}@${domain}`;
}

/**
 * Stands for an email address once its account is gone, so that signing up
 * again does not start a new count.
 */
function quotaKeyOf(email: string): string {
  const inbox = inboxOf(email);
  return createHmac("sha256", parseEnv(process.env).BETTER_AUTH_SECRET)
    .update(`usage-quota:${inbox}`)
    .digest("hex");
}

/** What has been used in the window, by this person and by everyone. */
async function countUsage(
  tx: Prisma.TransactionClient,
  userId: string,
  purpose: UsagePurpose,
  limit: UsageLimit,
) {
  const { email } = await tx.user.findUniqueOrThrow({
    where: { id: userId },
    select: { email: true },
  });
  const quotaKey = quotaKeyOf(email);
  const since = new Date(Date.now() - limit.windowMs);
  const recent = { purpose, createdAt: { gte: since } };
  const own = await tx.usageEvent.count({
    where: { ...recent, OR: [{ userId }, { quotaKey }] },
  });
  const all = await tx.usageEvent.count({ where: recent });
  const reached: LimitReached | null =
    own >= limit.max ? "limit" : all >= limit.appMax ? "busy" : null;
  if (reached === "busy") log.error("app usage limit reached", { purpose });

  return { quotaKey, all, reached };
}

/**
 * Forgets the addresses that no limit needs any more. Run outside any other
 * transaction, where it could deadlock with a deletion. Never throws: what it
 * misses, the next run takes. False when it failed.
 */
export async function eraseExpiredQuotaKeys(): Promise<boolean> {
  try {
    await db.usageEvent.updateMany({
      where: {
        quotaKey: { not: null },
        createdAt: { lt: new Date(Date.now() - KEY_LIFETIME_MS) },
      },
      data: { quotaKey: null },
    });
    return true;
  } catch (error) {
    const cause = error instanceof Error ? error.name : "unknown";
    log.error("expired quota keys not erased", { cause });
    return false;
  }
}

/**
 * A look before doing any work for a call. `reserveUsage` is what holds the
 * limit, as calls arriving together can all pass this.
 */
export async function usageLimitReached(
  userId: string,
  purpose: UsagePurpose,
  limit: UsageLimit,
): Promise<LimitReached | null> {
  const id = requireId("userId", userId);
  return (await countUsage(db, id, purpose, limit)).reached;
}

/**
 * Writes the row for a call before it is made, so that a call which fails or
 * never returns still counts. At a limit, no row is written.
 */
export async function reserveUsage({
  userId,
  purpose,
  model,
  limit,
}: Reservation): Promise<{ usageId: string } | { reached: LimitReached }> {
  const id = requireId("userId", userId);
  // One lock for everyone, or calls arriving together pass the app's limit.
  const lock = `usage:${purpose}`;

  await eraseExpiredQuotaKeys();

  return db.$transaction(async (tx) => {
    // Held until commit, so calls arriving together are counted one by one.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lock}))`;
    const { quotaKey, all, reached } = await countUsage(tx, id, purpose, limit);
    if (reached) return { reached };
    const used = all + 1;
    if (used >= limit.appMax * NEAR_APP_LIMIT) {
      const { appMax } = limit;
      log.warn("app usage near its limit", { purpose, used, appMax });
    }

    const row = await tx.usageEvent.create({
      data: {
        userId: id,
        quotaKey,
        purpose,
        model,
        inputTokens: 0,
        outputTokens: 0,
        costUsd: 0,
      },
      select: { id: true },
    });
    return { usageId: row.id };
  });
}

export async function recordUsage(
  userId: string,
  usageId: string,
  usage: TokenUsage & { costUsd: number; model?: string },
): Promise<void> {
  const { count } = await db.usageEvent.updateMany({
    where: {
      id: requireId("usageId", usageId),
      // No user means the account was deleted while the call was running.
      OR: [{ userId: requireId("userId", userId) }, { userId: null }],
    },
    data: usage,
  });
  if (count !== 1) throw new Error("No usage row to record against");
}

/**
 * A model's attempt that was declined and handed on. Its purpose is its own, so
 * that it counts towards cost and not towards a limit.
 */
export async function recordDeclinedAttempt(
  userId: string,
  purpose: UsagePurpose,
  attempt: TokenUsage & { costUsd: number; model: string },
): Promise<void> {
  const id = requireId("userId", userId);
  // No user when the account was deleted while the call was running.
  const user = await db.user.findUnique({ where: { id }, select: { id: true } });
  await db.usageEvent.create({
    data: {
      ...attempt,
      userId: user?.id ?? null,
      purpose: `${purpose}:declined`,
    },
  });
}
