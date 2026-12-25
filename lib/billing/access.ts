/**
 * Who has the paid plan. A person has it while one `PaidAccess` row is open:
 * started, not yet ended, and not revoked. An admin grants and revokes rows
 * by hand; a checkout provider's webhook writes its own through
 * `applyCheckoutEvent`.
 */

import { db } from "@/lib/db/client";
import { requireId } from "@/lib/db/require-id";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { AccessSource } from "@/lib/generated/prisma/enums";
import type { PlanKey } from "./plans";

export type PaidStatus =
  | { paid: false }
  /** `until` is null for no end. */
  | { paid: true; until: Date | null; source: AccessSource };

/** The rows that give the paid plan at `now`. */
export function openAt(now: Date): Prisma.PaidAccessWhereInput {
  return {
    revokedAt: null,
    startsAt: { lte: now },
    OR: [{ endsAt: null }, { endsAt: { gt: now } }],
  };
}

export async function paidStatus(
  userId: string,
  now = new Date(),
): Promise<PaidStatus> {
  const rows = await db.paidAccess.findMany({
    where: { userId: requireId("userId", userId), ...openAt(now) },
    select: { endsAt: true, source: true },
  });
  return statusOf(rows);
}

/** From open rows already read: the one that lasts longest decides the date. */
export function statusOf(
  rows: readonly { endsAt: Date | null; source: AccessSource }[],
): PaidStatus {
  if (rows.length === 0) return { paid: false };
  const longest =
    rows.find(({ endsAt }) => endsAt === null) ??
    rows.reduce((best, row) => (row.endsAt! > best.endsAt! ? row : best));
  return { paid: true, until: longest.endsAt, source: longest.source };
}

/** `months` from `from`, held to the month's last day: Jan 31 + 1 is Feb 28. */
export function addMonths(from: Date, months: number): Date {
  const result = new Date(from);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
  ).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

type Grant = {
  userId: string;
  /** Null for no end. */
  months: number | null;
  /** The admin's email. */
  by: string;
};

/** Paid access given by hand, from now. */
export async function grantAccess({ userId, months, by }: Grant): Promise<void> {
  if (months !== null && (!Number.isInteger(months) || months < 1)) {
    throw new RangeError("months must be a whole number of 1 or more");
  }
  const now = new Date();
  await db.paidAccess.create({
    data: {
      userId: requireId("userId", userId),
      source: "MANUAL",
      plan: "manual",
      startsAt: now,
      endsAt: months === null ? null : addMonths(now, months),
      grantedBy: by,
    },
  });
}

/**
 * Ends every open row given by hand. Access paid through checkout is left as
 * it is: the provider would keep charging, so it is cancelled there.
 * Returns how many rows it ended.
 */
export async function revokeAccess({
  userId,
  by,
}: {
  userId: string;
  by: string;
}): Promise<number> {
  const now = new Date();
  const { count } = await db.paidAccess.updateMany({
    where: { userId: requireId("userId", userId), source: "MANUAL", ...openAt(now) },
    data: { revokedAt: now, revokedBy: by },
  });
  return count;
}

/** What a checkout provider's webhook says about one subscription. */
export type CheckoutEvent = {
  /** The provider's own id for the subscription. */
  providerRef: string;
  userId: string;
  plan: PlanKey;
  /** When the paid period ends. Null for no end. */
  endsAt: Date | null;
  /** True once the subscription has ended, whenever it was cancelled. */
  ended: boolean;
  /** When the provider says the event happened. */
  occurredAt: Date;
};

export class CheckoutOwnerError extends Error {
  constructor() {
    super("The subscription belongs to another account");
    this.name = "CheckoutOwnerError";
  }
}

export class CheckoutUserGoneError extends Error {
  constructor() {
    super("The subscription's account does not exist");
    this.name = "CheckoutUserGoneError";
  }
}

/**
 * Creates or updates the row for one subscription. Safe to repeat, as
 * providers send a webhook more than once, and in any order: an event older
 * than the one the row last took changes nothing, and once a subscription has
 * ended, a late renewal never opens it again. Paying again is a new
 * subscription, with its own reference.
 */
export async function applyCheckoutEvent(event: CheckoutEvent): Promise<void> {
  const userId = requireId("userId", event.userId);
  const providerRef = requireId("providerRef", event.providerRef);
  const now = new Date();
  await db.$transaction(async (tx) => {
    const existing = await tx.paidAccess.findUnique({
      where: { providerRef },
      select: { userId: true, revokedAt: true, providerEventAt: true },
    });
    // A subscription never moves to another account.
    if (existing && existing.userId !== userId) throw new CheckoutOwnerError();
    if (existing?.revokedAt) return;
    if (existing?.providerEventAt && event.occurredAt < existing.providerEventAt) return;
    if (!existing && (await tx.user.count({ where: { id: userId } })) === 0) {
      throw new CheckoutUserGoneError();
    }
    const state = {
      plan: event.plan,
      endsAt: event.endsAt,
      revokedAt: event.ended ? now : null,
      providerEventAt: event.occurredAt,
    };
    await tx.paidAccess.upsert({
      where: { providerRef },
      create: { userId, providerRef, source: "CHECKOUT", startsAt: now, ...state },
      update: state,
    });
  });
}
