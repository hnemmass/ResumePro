/** The free first resume, once a person, even after the account is deleted. */

import { createHmac } from "node:crypto";
import { parseEnv } from "@/lib/env";
import type { Prisma } from "@/lib/generated/prisma/client";
import { log } from "@/lib/log";
import { db } from "./client";
import { requireId } from "./require-id";
import { inboxOf } from "./usage";

/** How long the record is kept, as the privacy page says. */
const KEPT_MONTHS = 24;

export class FreeResumeUsedError extends Error {
  constructor() {
    super("The free resume has been used");
    this.name = "FreeResumeUsedError";
  }
}

async function emailKeyOf(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<string> {
  const secret = parseEnv(process.env).FREE_RESUME_SECRET;
  if (!secret) throw new Error("FREE_RESUME_SECRET is not set");
  const { email } = await tx.user.findUniqueOrThrow({
    where: { id: requireId("userId", userId) },
    select: { email: true },
  });
  return createHmac("sha256", secret).update(inboxOf(email)).digest("hex");
}

export async function freeResumeUsed(userId: string): Promise<boolean> {
  const emailKey = await emailKeyOf(db, userId);
  return (await db.freeResume.count({ where: { emailKey } })) > 0;
}

/**
 * Call inside the transaction that saves the resume. Throws
 * `FreeResumeUsedError`, which rolls it back. Of two arriving together, the
 * second waits for the first to commit and then throws.
 */
export async function spendFreeResume(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<void> {
  const emailKey = await emailKeyOf(tx, userId);
  const { count } = await tx.freeResume.createMany({
    data: [{ emailKey }],
    skipDuplicates: true,
  });
  if (count !== 1) throw new FreeResumeUsedError();
}

/** Never throws: what it misses, the next run takes. False when it failed. */
export async function eraseExpiredFreeResumes(): Promise<boolean> {
  const cutoff = new Date();
  cutoff.setUTCMonth(cutoff.getUTCMonth() - KEPT_MONTHS);
  try {
    await db.freeResume.deleteMany({ where: { usedAt: { lt: cutoff } } });
    return true;
  } catch (error) {
    const cause = error instanceof Error ? error.name : "unknown";
    log.error("expired free resume records not erased", { cause });
    return false;
  }
}
