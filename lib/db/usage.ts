import type { TokenUsage } from "@/lib/ai/pricing";
import { db } from "./client";
import { requireId } from "./require-id";

export type UsagePurpose = "import";

export type UsageLimit = { max: number; windowMs: number };

type Reservation = {
  userId: string;
  purpose: UsagePurpose;
  model: string;
  limit: UsageLimit;
};

/**
 * Writes the row for a call before it is made, so that a call which fails or
 * never returns still counts. Returns null when the user is at the limit.
 */
export async function reserveUsage({
  userId,
  purpose,
  model,
  limit,
}: Reservation): Promise<string | null> {
  const id = requireId("userId", userId);
  const key = `usage:${purpose}:${id}`;

  return db.$transaction(async (tx) => {
    // Held until commit, so calls arriving together are counted one by one.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
    const since = new Date(Date.now() - limit.windowMs);
    const used = await tx.usageEvent.count({
      where: { userId: id, purpose, createdAt: { gte: since } },
    });
    if (used >= limit.max) return null;

    const row = await tx.usageEvent.create({
      data: {
        userId: id,
        purpose,
        model,
        inputTokens: 0,
        outputTokens: 0,
        costUsd: 0,
      },
      select: { id: true },
    });
    return row.id;
  });
}

export async function recordUsage(
  userId: string,
  usageId: string,
  usage: TokenUsage & { costUsd: number },
): Promise<void> {
  const { count } = await db.usageEvent.updateMany({
    where: {
      id: requireId("usageId", usageId),
      userId: requireId("userId", userId),
    },
    data: usage,
  });
  if (count !== 1) throw new Error("No usage row to record against");
}
