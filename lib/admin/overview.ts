/** What the admin page shows: who signed up, who pays, and what AI costs. */

import { openAt, type PaidStatus, statusOf } from "@/lib/billing/access";
import { db } from "@/lib/db/client";
import type { UsagePurpose } from "@/lib/db/usage";

const DAY_MS = 24 * 60 * 60 * 1000;
/** The longest list the page shows at once. */
export const USER_LIST_SIZE = 50;

export type CostLine = { purpose: string; calls: number; costUsd: number };

export type Totals = {
  users: number;
  /**
   * Verified people with an open paid-access row, as `hasPaidPlan` counts
   * them. `TAILOR_EMAILS` is not counted.
   */
  paying: number;
  day: CostLine[];
  month: CostLine[];
};

async function costSince(since: Date): Promise<CostLine[]> {
  const rows = await db.usageEvent.groupBy({
    by: ["purpose"],
    where: { createdAt: { gte: since } },
    _count: { _all: true },
    _sum: { costUsd: true },
    orderBy: { purpose: "asc" },
  });
  return rows.map((row) => ({
    purpose: row.purpose,
    calls: row._count._all,
    costUsd: Number(row._sum.costUsd ?? 0),
  }));
}

export async function adminTotals(now = new Date()): Promise<Totals> {
  const [users, paying, day, month] = await Promise.all([
    db.user.count(),
    db.user.count({ where: { emailVerified: true, paidAccess: { some: openAt(now) } } }),
    costSince(new Date(now.getTime() - DAY_MS)),
    costSince(new Date(now.getTime() - 30 * DAY_MS)),
  ]);
  return { users, paying, day, month };
}

export type AdminUser = {
  id: string;
  email: string;
  emailVerified: boolean;
  createdAt: Date;
  status: PaidStatus;
  /** Whether revoking would end anything: an open row given by hand. */
  grantedByHand: boolean;
  costUsd30d: number;
  tailorings30d: number;
};

const TAILORING: UsagePurpose = "tailoring";

/**
 * The newest people first, or those whose address contains `search`.
 * Cost and tailorings are over the last 30 days.
 */
export async function adminUsers(search = "", now = new Date()): Promise<AdminUser[]> {
  const term = search.trim().slice(0, 200);
  const users = await db.user.findMany({
    where: term ? { email: { contains: term, mode: "insensitive" } } : {},
    orderBy: { createdAt: "desc" },
    take: USER_LIST_SIZE,
    select: {
      id: true,
      email: true,
      emailVerified: true,
      createdAt: true,
      paidAccess: { where: openAt(now), select: { endsAt: true, source: true } },
    },
  });
  if (users.length === 0) return [];

  const usage = await db.usageEvent.groupBy({
    by: ["userId", "purpose"],
    where: {
      userId: { in: users.map(({ id }) => id) },
      createdAt: { gte: new Date(now.getTime() - 30 * DAY_MS) },
    },
    _count: { _all: true },
    _sum: { costUsd: true },
  });

  return users.map(({ paidAccess, ...user }) => {
    const own = usage.filter((row) => row.userId === user.id);
    return {
      ...user,
      status: statusOf(paidAccess),
      grantedByHand: paidAccess.some(({ source }) => source === "MANUAL"),
      costUsd30d: own.reduce((sum, row) => sum + Number(row._sum.costUsd ?? 0), 0),
      tailorings30d: own.find((row) => row.purpose === TAILORING)?._count._all ?? 0,
    };
  });
}
