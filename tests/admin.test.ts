import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { changeAccessAction } from "@/app/admin/actions";
import { isAdmin, requireAdmin } from "@/lib/admin/access";
import { adminTotals, adminUsers, USER_LIST_SIZE } from "@/lib/admin/overview";
import { applyCheckoutEvent, grantAccess, paidStatus } from "@/lib/billing/access";
import { db } from "@/lib/db/client";
import { createUserWithData } from "./factories";

type User = { id: string; email: string; emailVerified: boolean };

const current = vi.hoisted(() => ({ user: null as User | null }));

vi.mock("@/lib/auth/require-user", () => ({
  requireUser: async () => {
    if (!current.user) throw new Error("redirect:/sign-in");
    return current.user;
  },
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("not-found");
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const ADMIN = "boss@example.test";
const DAY = 24 * 60 * 60 * 1000;

function signedInAsAdmin() {
  vi.stubEnv("ADMIN_EMAILS", ADMIN);
  current.user = { id: "admin-id", email: ADMIN, emailVerified: true };
}

const grant = (fields: Record<string, string>) =>
  changeAccessAction({}, form({ intent: "grant", ...fields }));
const revoke = (fields: Record<string, string>) =>
  changeAccessAction({}, form({ intent: "revoke", ...fields }));

/** The factory's people have not verified their address. */
async function verifiedPerson() {
  const { user } = await createUserWithData();
  return db.user.update({ where: { id: user.id }, data: { emailVerified: true } });
}

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

beforeEach(async () => {
  current.user = null;
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  // Totals count everyone, so each test starts from none.
  await db.user.deleteMany();
  await db.usageEvent.deleteMany();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

afterAll(async () => {
  await db.user.deleteMany();
  await db.$disconnect();
});

describe("who is an admin", () => {
  test("only a verified address on the list", () => {
    vi.stubEnv("ADMIN_EMAILS", ` other@example.test, ${ADMIN.toUpperCase()} `);

    expect(isAdmin({ email: ADMIN, emailVerified: true })).toBe(true);
    expect(isAdmin({ email: ADMIN, emailVerified: false })).toBe(false);
    expect(isAdmin({ email: "sam@example.test", emailVerified: true })).toBe(false);
  });

  test("no one when the list is empty", () => {
    vi.stubEnv("ADMIN_EMAILS", "");

    expect(isAdmin({ email: ADMIN, emailVerified: true })).toBe(false);
  });

  test("anyone else gets not found, and signed out goes to sign in", async () => {
    vi.stubEnv("ADMIN_EMAILS", ADMIN);
    await expect(requireAdmin()).rejects.toThrow("redirect:/sign-in");

    current.user = { id: "x", email: "sam@example.test", emailVerified: true };
    await expect(requireAdmin()).rejects.toThrow("not-found");
  });
});

describe("the admin's actions", () => {
  test("are refused to anyone else, before anything changes", async () => {
    const { user } = await createUserWithData();
    vi.stubEnv("ADMIN_EMAILS", ADMIN);
    current.user = { id: user.id, email: user.email, emailVerified: true };

    await expect(grant({ userId: user.id, length: "none" })).rejects.toThrow(
      "not-found",
    );
    await expect(revoke({ userId: user.id })).rejects.toThrow("not-found");
    expect(await db.paidAccess.count()).toBe(0);
  });

  test.each([
    ["1", 1],
    ["3", 3],
    ["none", null],
  ])("grants %s, and records who", async (length, months) => {
    const user = await verifiedPerson();
    signedInAsAdmin();

    const state = await grant({ userId: user.id, length });

    expect(state.message).toContain(user.email);
    const [row] = await db.paidAccess.findMany({ where: { userId: user.id } });
    expect(row.grantedBy).toBe(ADMIN);
    expect(row.endsAt === null).toBe(months === null);
  });

  test.each<Record<string, string>>([{ length: "12" }, { length: "" }, {}])("refuses the length %j", async (fields) => {
    const user = await verifiedPerson();
    signedInAsAdmin();

    const state = await grant({ userId: user.id, ...fields });

    expect(state.error).toBe("Reload the page and try again.");
    expect(await db.paidAccess.count()).toBe(0);
  });

  test("says when the account is gone", async () => {
    signedInAsAdmin();

    expect(await grant({ userId: "gone", length: "1" })).toEqual({
      error: "That account no longer exists.",
    });
    expect(await revoke({ userId: "gone" })).toEqual({
      error: "That account no longer exists.",
    });
    expect(await revoke({})).toEqual({
      error: "Reload the page and try again.",
    });
  });

  test("refuses an unknown intent", async () => {
    const user = await verifiedPerson();
    signedInAsAdmin();

    expect(await changeAccessAction({}, form({ intent: "delete", userId: user.id }))).toEqual({
      error: "Reload the page and try again.",
    });
  });

  test("won't grant to an address that was never verified", async () => {
    const { user } = await createUserWithData();
    signedInAsAdmin();

    const state = await grant({ userId: user.id, length: "1" });

    expect(state.error).toMatch(/hasn't verified/);
    expect(await db.paidAccess.count()).toBe(0);
  });

  test("revokes what was given by hand", async () => {
    const user = await verifiedPerson();
    signedInAsAdmin();
    await grant({ userId: user.id, length: "1" });

    const state = await revoke({ userId: user.id });

    expect(state.message).toContain(user.email);
    expect(await paidStatus(user.id)).toEqual({ paid: false });
    expect((await revoke({ userId: user.id })).error).toMatch(
      /no paid plan given by hand/,
    );
  });

  test("says so when saving fails", async () => {
    const user = await verifiedPerson();
    signedInAsAdmin();
    vi.spyOn(db.paidAccess, "create").mockRejectedValueOnce(new Error("down"));
    vi.spyOn(db.paidAccess, "updateMany").mockRejectedValueOnce(new Error("down"));

    const failed = { error: "We couldn't save that. Nothing changed. Try again." };
    expect(await grant({ userId: user.id, length: "1" })).toEqual(failed);
    expect(await revoke({ userId: user.id })).toEqual(failed);
  });
});

describe("the admin overview", () => {
  test("counts people, payers and request cost by kind", async () => {
    const payer = await verifiedPerson();
    const { user: free } = await createUserWithData();
    await grantAccess({ userId: payer.id, months: 1, by: ADMIN });
    await db.usageEvent.createMany({
      data: [
        { userId: payer.id, purpose: "tailoring", model: "m", inputTokens: 1, outputTokens: 1, costUsd: "0.02" },
        { userId: free.id, purpose: "analysis", model: "m", inputTokens: 1, outputTokens: 1, costUsd: "0.001", createdAt: new Date(Date.now() - 3 * DAY) },
        { userId: null, purpose: "analysis", model: "m", inputTokens: 1, outputTokens: 1, costUsd: "1", createdAt: new Date(Date.now() - 40 * DAY) },
      ],
    });

    // Unverified, so the plan does nothing and isn't counted.
    await grantAccess({ userId: free.id, months: 1, by: ADMIN });

    const totals = await adminTotals();

    expect(totals.users).toBe(2);
    expect(totals.paying).toBe(1);
    // The factory adds one analysis for each person, today.
    expect(totals.day).toEqual([
      { purpose: "analysis", calls: 2, costUsd: 0.0002 },
      { purpose: "tailoring", calls: 1, costUsd: 0.02 },
    ]);
    expect(totals.month).toContainEqual({ purpose: "analysis", calls: 3, costUsd: 0.0012 });
  });

  test("lists people newest first, with their plan, cost and tailorings", async () => {
    const { user: older } = await createUserWithData();
    const { user: newer } = await createUserWithData();
    await db.user.update({ where: { id: older.id }, data: { createdAt: new Date(Date.now() - DAY) } });
    await grantAccess({ userId: newer.id, months: null, by: ADMIN });
    await db.usageEvent.create({
      data: { userId: newer.id, purpose: "tailoring", model: "m", inputTokens: 1, outputTokens: 1, costUsd: "0.05" },
    });

    const users = await adminUsers();

    expect(users.map(({ id }) => id)).toEqual([newer.id, older.id]);
    expect(users[0]).toMatchObject({
      status: { paid: true, until: null, source: "MANUAL" },
      grantedByHand: true,
      tailorings30d: 1,
    });
    expect(users[0].costUsd30d).toBeCloseTo(0.0501);
    expect(users[1]).toMatchObject({ status: { paid: false }, grantedByHand: false, tailorings30d: 0 });
  });

  test("marks access through checkout as not given by hand", async () => {
    const { user } = await createUserWithData();
    await applyCheckoutEvent({ providerRef: "sub_1", userId: user.id, plan: "monthly", endsAt: null, ended: false, occurredAt: new Date() });

    const [row] = await adminUsers();

    expect(row).toMatchObject({ status: { paid: true, source: "CHECKOUT" }, grantedByHand: false });
  });

  test("finds people by part of their address, ignoring capitals", async () => {
    const { user } = await createUserWithData();
    await createUserWithData();

    const found = await adminUsers(`  ${user.email.slice(0, 8).toUpperCase()} `);

    expect(found.map(({ id }) => id)).toEqual([user.id]);
    expect(await adminUsers("nobody-has-this")).toEqual([]);
  });

  test(`shows ${USER_LIST_SIZE} at most`, async () => {
    await db.user.createMany({
      data: Array.from({ length: USER_LIST_SIZE + 1 }, (_, index) => ({
        id: `bulk-${index}`,
        name: "Bulk",
        email: `bulk-${index}@example.test`,
      })),
    });

    expect(await adminUsers()).toHaveLength(USER_LIST_SIZE);
  });
});
