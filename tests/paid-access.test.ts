import { afterAll, afterEach, describe, expect, test, vi } from "vitest";
import {
  addMonths,
  applyCheckoutEvent,
  CheckoutOwnerError,
  CheckoutUserGoneError,
  grantAccess,
  paidStatus,
  revokeAccess,
} from "@/lib/billing/access";
import { formatDay, planLabel } from "@/lib/billing/describe";
import { hasPaidPlan, listedAsPaying, planOf } from "@/lib/billing/paid";
import { isPlanKey, PLANS } from "@/lib/billing/plans";
import { db } from "@/lib/db/client";
import { createUserWithData } from "./factories";

const DAY = 24 * 60 * 60 * 1000;
const ADMIN = "admin@example.test";

async function aUser() {
  const { user } = await createUserWithData();
  return user;
}

const openRow = (userId: string, data: { startsAt?: Date; endsAt?: Date | null }) =>
  db.paidAccess.create({
    data: { userId, source: "MANUAL", plan: "manual", ...data },
  });

afterEach(() => {
  vi.unstubAllEnvs();
});

afterAll(async () => {
  await db.user.deleteMany();
  await db.$disconnect();
});

describe("addMonths", () => {
  test("adds whole months in UTC", () => {
    expect(addMonths(new Date("2026-12-21T18:00:00Z"), 1)).toEqual(
      new Date("2027-01-21T18:00:00Z"),
    );
    expect(addMonths(new Date("2026-12-21T18:00:00Z"), 3)).toEqual(
      new Date("2027-03-21T18:00:00Z"),
    );
  });

  test("holds the day to the end of a shorter month", () => {
    expect(addMonths(new Date("2027-01-31T00:00:00Z"), 1)).toEqual(
      new Date("2027-02-28T00:00:00Z"),
    );
  });
});

describe("paidStatus", () => {
  test("is free with no rows", async () => {
    const user = await aUser();

    expect(await paidStatus(user.id)).toEqual({ paid: false });
  });

  test("ignores rows that have ended, were revoked or have not started", async () => {
    const user = await aUser();
    await openRow(user.id, { startsAt: new Date(Date.now() - 2 * DAY), endsAt: new Date(Date.now() - DAY) });
    await openRow(user.id, { startsAt: new Date(Date.now() + DAY) });
    await db.paidAccess.create({
      data: { userId: user.id, source: "MANUAL", plan: "manual", revokedAt: new Date() },
    });

    expect(await paidStatus(user.id)).toEqual({ paid: false });
  });

  test("shows the latest end of the open rows", async () => {
    const user = await aUser();
    const later = new Date(Date.now() + 30 * DAY);
    await openRow(user.id, { endsAt: new Date(Date.now() + DAY) });
    await openRow(user.id, { endsAt: later });

    expect(await paidStatus(user.id)).toEqual({ paid: true, until: later, source: "MANUAL" });
  });

  test("a row with no end beats one that ends", async () => {
    const user = await aUser();
    await openRow(user.id, { endsAt: new Date(Date.now() + DAY) });
    await openRow(user.id, { endsAt: null });

    expect(await paidStatus(user.id)).toMatchObject({ paid: true, until: null });
  });

  test("counts only the person's own rows", async () => {
    const owner = await aUser();
    const other = await aUser();
    await openRow(owner.id, {});

    expect(await paidStatus(other.id)).toEqual({ paid: false });
  });

  test("refuses an empty id rather than reading everyone's rows", async () => {
    await expect(paidStatus("")).rejects.toThrow(/userId/);
  });
});

describe("grantAccess and revokeAccess", () => {
  test("grants by hand for a number of months, and records who", async () => {
    const user = await aUser();

    await grantAccess({ userId: user.id, months: 3, by: ADMIN });

    const [row] = await db.paidAccess.findMany({ where: { userId: user.id } });
    expect(row).toMatchObject({ source: "MANUAL", plan: "manual", grantedBy: ADMIN });
    expect(row.endsAt).toEqual(addMonths(row.startsAt, 3));
    expect((await paidStatus(user.id)).paid).toBe(true);
  });

  test("grants with no end", async () => {
    const user = await aUser();

    await grantAccess({ userId: user.id, months: null, by: ADMIN });

    expect(await paidStatus(user.id)).toMatchObject({ paid: true, until: null });
  });

  test.each([0, -1, 1.5])("refuses %s months", async (months) => {
    const user = await aUser();

    await expect(grantAccess({ userId: user.id, months, by: ADMIN })).rejects.toThrow(RangeError);
  });

  test("revokes what was given by hand, and records who", async () => {
    const user = await aUser();
    await grantAccess({ userId: user.id, months: 1, by: ADMIN });
    await grantAccess({ userId: user.id, months: null, by: ADMIN });

    expect(await revokeAccess({ userId: user.id, by: ADMIN })).toBe(2);

    expect(await paidStatus(user.id)).toEqual({ paid: false });
    const rows = await db.paidAccess.findMany({ where: { userId: user.id } });
    expect(rows.every((row) => row.revokedBy === ADMIN && row.revokedAt)).toBe(true);
  });

  test("leaves access paid through checkout alone", async () => {
    const user = await aUser();
    await applyCheckoutEvent({
      providerRef: `sub_${user.id}`,
      userId: user.id,
      plan: "monthly",
      endsAt: new Date(Date.now() + 30 * DAY),
      ended: false,
      occurredAt: new Date(),
    });

    expect(await revokeAccess({ userId: user.id, by: ADMIN })).toBe(0);
    expect((await paidStatus(user.id)).paid).toBe(true);
  });
});

describe("applyCheckoutEvent", () => {
  test("opens, renews and ends one subscription", async () => {
    const user = await aUser();
    const ref = `sub_${user.id}`;
    const event = { providerRef: ref, userId: user.id, plan: "monthly" as const, ended: false, occurredAt: new Date() };

    await applyCheckoutEvent({ ...event, endsAt: new Date(Date.now() + DAY) });
    const renewed = new Date(Date.now() + 31 * DAY);
    await applyCheckoutEvent({ ...event, endsAt: renewed });
    // Sent twice, as providers do.
    await applyCheckoutEvent({ ...event, endsAt: renewed });

    expect(await paidStatus(user.id)).toEqual({ paid: true, until: renewed, source: "CHECKOUT" });
    expect(await db.paidAccess.count({ where: { userId: user.id } })).toBe(1);

    await applyCheckoutEvent({ ...event, endsAt: renewed, ended: true, occurredAt: new Date() });
    expect(await paidStatus(user.id)).toEqual({ paid: false });
  });

  test("never opens an ended subscription again, whatever comes late", async () => {
    const user = await aUser();
    const event = { providerRef: `sub_${user.id}`, userId: user.id, plan: "monthly" as const };
    await applyCheckoutEvent({ ...event, endsAt: new Date(Date.now() + DAY), ended: true, occurredAt: new Date() });

    await applyCheckoutEvent({ ...event, endsAt: new Date(Date.now() + 31 * DAY), ended: false, occurredAt: new Date() });

    expect(await paidStatus(user.id)).toEqual({ paid: false });
  });

  test("never lets an older event sent late undo a newer one", async () => {
    const user = await aUser();
    const event = { providerRef: `sub_${user.id}`, userId: user.id, plan: "monthly" as const, ended: false };
    const renewed = new Date(Date.now() + 31 * DAY);
    await applyCheckoutEvent({ ...event, endsAt: renewed, occurredAt: new Date("2027-01-25T00:00:00Z") });

    await applyCheckoutEvent({
      ...event,
      endsAt: new Date(Date.now() + DAY),
      occurredAt: new Date("2026-12-25T00:00:00Z"),
    });

    expect(await paidStatus(user.id)).toEqual({ paid: true, until: renewed, source: "CHECKOUT" });
  });

  test("refuses a subscription for an account that is gone", async () => {
    await expect(
      applyCheckoutEvent({ providerRef: "sub_gone", userId: "gone", plan: "monthly", endsAt: null, ended: false, occurredAt: new Date() }),
    ).rejects.toThrow(CheckoutUserGoneError);
  });

  test("never moves a subscription to another account", async () => {
    const owner = await aUser();
    const other = await aUser();
    const ref = `sub_${owner.id}`;
    const event = { providerRef: ref, plan: "quarterly" as const, endsAt: null, ended: false, occurredAt: new Date() };
    await applyCheckoutEvent({ ...event, userId: owner.id });

    await expect(applyCheckoutEvent({ ...event, userId: other.id })).rejects.toThrow(
      CheckoutOwnerError,
    );
    expect(await paidStatus(other.id)).toEqual({ paid: false });
  });

  test("refuses an empty reference", async () => {
    const user = await aUser();

    await expect(
      applyCheckoutEvent({ providerRef: "", userId: user.id, plan: "monthly", endsAt: null, ended: false, occurredAt: new Date() }),
    ).rejects.toThrow(/providerRef/);
  });
});

describe("hasPaidPlan", () => {
  test("counts an address on the list without a row", async () => {
    const user = await aUser();
    vi.stubEnv("TAILOR_EMAILS", ` other@example.test, ${user.email.toUpperCase()} `);

    expect(listedAsPaying(user)).toBe(true);
    expect(await hasPaidPlan({ ...user, emailVerified: true })).toBe(true);
  });

  test("counts open paid access", async () => {
    const user = await aUser();
    await grantAccess({ userId: user.id, months: 1, by: ADMIN });

    expect(await hasPaidPlan({ ...user, emailVerified: true })).toBe(true);
  });

  test("refuses an unverified address, even with access", async () => {
    const user = await aUser();
    vi.stubEnv("TAILOR_EMAILS", user.email);
    await grantAccess({ userId: user.id, months: 1, by: ADMIN });

    expect(await hasPaidPlan({ ...user, emailVerified: false })).toBe(false);
  });

  test.each(["", " , "])("refuses everyone else when the list is %j", async (list) => {
    const user = await aUser();
    vi.stubEnv("TAILOR_EMAILS", list);

    expect(listedAsPaying(user)).toBe(false);
    expect(await hasPaidPlan({ ...user, emailVerified: true })).toBe(false);
  });

  test("refuses a variant of a listed address", () => {
    vi.stubEnv("TAILOR_EMAILS", "sam@example.test");

    expect(listedAsPaying({ email: "sam+extra@example.test" })).toBe(false);
  });
});

describe("planOf", () => {
  test("gives the screens the same answer as hasPaidPlan", async () => {
    const user = await aUser();
    await grantAccess({ userId: user.id, months: 1, by: ADMIN });

    expect(await planOf({ ...user, emailVerified: true })).toMatchObject({
      paid: true,
      listed: false,
      status: { paid: true },
    });
    expect(await planOf({ ...user, emailVerified: false })).toEqual({
      paid: false,
      listed: false,
      status: { paid: false },
    });
  });

  test("marks an address on the list", async () => {
    const user = await aUser();
    vi.stubEnv("TAILOR_EMAILS", user.email);

    expect(await planOf({ ...user, emailVerified: true })).toEqual({
      paid: true,
      listed: true,
      status: { paid: false },
    });
  });
});

describe("how a plan reads", () => {
  test("names the plan and its end", () => {
    const until = new Date("2027-01-21T23:30:00Z");

    expect(planLabel({ paid: false }, false)).toBe("free plan");
    expect(planLabel({ paid: true, until: null, source: "MANUAL" }, false)).toBe("paid plan");
    expect(planLabel({ paid: true, until, source: "CHECKOUT" }, false)).toBe(
      "paid plan until 21 Jan 2027",
    );
    expect(planLabel({ paid: false }, true)).toBe("paid plan");
    expect(formatDay(until)).toBe("21 Jan 2027");
  });

  test("knows its plans", () => {
    expect(Object.keys(PLANS)).toEqual(["monthly", "quarterly"]);
    expect(isPlanKey("monthly")).toBe(true);
    expect(isPlanKey("toString")).toBe(false);
    expect(isPlanKey(undefined)).toBe(false);
  });
});
