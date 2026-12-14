import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { deleteUser } from "@/lib/db/account";
import { db } from "@/lib/db/client";
import { recordUsage, reserveUsage, usageLimitReached } from "@/lib/db/usage";
import { createUserWithData } from "./factories";

const DAY_MS = 24 * 60 * 60 * 1000;
const limit = { max: 2, appMax: 100, windowMs: DAY_MS };

async function newUserId(): Promise<string> {
  const { user } = await createUserWithData();
  // The factory's row would otherwise count.
  await db.usageEvent.deleteMany({ where: { userId: user.id } });
  return user.id;
}

async function userWithEmail(email: string): Promise<string> {
  const id = await newUserId();
  await db.user.update({ where: { id }, data: { email } });
  return id;
}

const reserve = (userId: string, held = limit) =>
  reserveUsage({ userId, purpose: "import", model: "test-model", limit: held });

async function reservedId(userId: string): Promise<string> {
  const result = await reserve(userId);
  if (!("usageId" in result)) throw new Error("Nothing was reserved");
  return result.usageId;
}

const rowsOf = (userId: string) =>
  db.usageEvent.findMany({ where: { userId } });

const rowById = (id: string) =>
  db.usageEvent.findUniqueOrThrow({ where: { id } });

const age = (id: string) =>
  db.usageEvent.update({
    where: { id },
    data: { createdAt: new Date(Date.now() - DAY_MS - 1000) },
  });

const used = {
  inputTokens: 8_000,
  outputTokens: 2_000,
  cacheReadTokens: 10,
  cacheWriteTokens: 20,
  costUsd: 0.0018,
};

/** What the code under test printed. */
let logged: string;

// The limit for the whole app counts every row, whoever left it.
beforeEach(async () => {
  await db.usageEvent.deleteMany();
  logged = "";
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    logged += String(chunk);
    return true;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await db.usageEvent.deleteMany();
  await db.user.deleteMany();
  await db.$disconnect();
});

describe("reserving a call", () => {
  test("writes a row with no cost yet", async () => {
    const userId = await newUserId();

    const id = await reservedId(userId);

    const [row] = await rowsOf(userId);
    expect(row).toMatchObject({
      id,
      purpose: "import",
      model: "test-model",
      inputTokens: 0,
      outputTokens: 0,
    });
    expect(row.costUsd.toNumber()).toBe(0);
  });

  test("refuses once the limit is reached, without writing a row", async () => {
    const userId = await newUserId();
    await reserve(userId);
    await reserve(userId);

    expect(await reserve(userId)).toEqual({ reached: "limit" });
    expect(await usageLimitReached(userId, "import", limit)).toBe("limit");
    expect(await rowsOf(userId)).toHaveLength(2);
  });

  test("holds the limit when calls arrive together", async () => {
    const userId = await newUserId();

    await Promise.all(Array.from({ length: 6 }, () => reserve(userId)));

    expect(await rowsOf(userId)).toHaveLength(2);
  });

  test("forgets calls older than the window", async () => {
    const userId = await newUserId();
    await age(await reservedId(userId));
    await age(await reservedId(userId));

    expect(await reserve(userId)).toHaveProperty("usageId");
  });

  test("counts each user separately", async () => {
    const first = await newUserId();
    const second = await newUserId();
    await reserve(first);
    await reserve(first);

    expect(await reserve(second)).toHaveProperty("usageId");
  });

  test("refuses an empty user id", async () => {
    await expect(reserve("")).rejects.toThrow(/userId/);
  });
});

describe("deleting the account and signing up again", () => {
  test.each([
    ["the same address", "repeat@example.test"],
    ["the address in capitals", "REPEAT@Example.test"],
    ["the address with a tag", "repeat+2@example.test"],
  ])("does not reset the limit for %s", async (_, again) => {
    const first = await userWithEmail("repeat@example.test");
    await reserve(first);
    await reserve(first);
    await deleteUser(first);

    const second = await userWithEmail(again);

    expect(await reserve(second)).toEqual({ reached: "limit" });
    expect(await usageLimitReached(second, "import", limit)).toBe("limit");
    await deleteUser(second);
  });

  test.each([
    ["dots", "re.pe.at@gmail.com"],
    ["the other Gmail domain", "repeat@googlemail.com"],
  ])("does not reset a Gmail limit with %s", async (_, again) => {
    const first = await userWithEmail("repeat@gmail.com");
    await reserve(first);
    await reserve(first);
    await deleteUser(first);

    const second = await userWithEmail(again);

    expect(await reserve(second)).toEqual({ reached: "limit" });
    await deleteUser(second);
  });

  test("keeps dots apart for other providers", async () => {
    const first = await userWithEmail("dot.ted@example.test");
    await reserve(first);
    await reserve(first);
    await deleteUser(first);

    const second = await userWithEmail("dotted@example.test");

    expect(await reserve(second)).toHaveProperty("usageId");
    await deleteUser(second);
  });

  test("keeps what the call cost, with no user and no address", async () => {
    const userId = await userWithEmail("kept@example.test");
    const id = await reservedId(userId);
    await recordUsage(userId, id, used);

    await deleteUser(userId);

    const row = await rowById(id);
    expect(row.userId).toBeNull();
    expect(row.costUsd.toNumber()).toBe(0.0018);
    expect(row.quotaKey).toMatch(/^[0-9a-f]{64}$/);
  });

  test("records a call that ends after the account is gone", async () => {
    const userId = await newUserId();
    const id = await reservedId(userId);
    await deleteUser(userId);

    await recordUsage(userId, id, used);

    expect((await rowById(id)).inputTokens).toBe(8_000);
  });

  test.each([
    ["the next call", async () => void (await reserve(await newUserId()))],
    ["the next account deletion", async () => deleteUser(await newUserId())],
  ])("erases an expired key at %s", async (_, then) => {
    const id = await reservedId(await newUserId());
    await age(id);

    await then();

    expect((await rowById(id)).quotaKey).toBeNull();
  });
});

describe("erasing expired keys", () => {
  test("does not stop a call when it fails", async () => {
    const userId = await newUserId();
    vi.spyOn(db.usageEvent, "updateMany").mockRejectedValue(new Error("deadlock"));

    expect(await reserve(userId)).toHaveProperty("usageId");
    expect(logged).toContain("expired quota keys not erased");
  });
});

describe("the limit for the whole app", () => {
  const small = { ...limit, appMax: 3 };

  test("stops everyone once it is reached", async () => {
    for (let call = 0; call < 3; call += 1) await reserve(await newUserId(), small);
    const userId = await newUserId();

    expect(await reserve(userId, small)).toEqual({ reached: "busy" });
    expect(await usageLimitReached(userId, "import", small)).toBe("busy");
    expect(await rowsOf(userId)).toHaveLength(0);
  });

  // The importer looks before it reserves, so the look is where this shows.
  test("says so in the log when the look finds it reached", async () => {
    const full = { ...limit, appMax: 0 };

    await usageLimitReached(await newUserId(), "import", full);

    expect(logged).toContain("app usage limit reached");
  });

  test("holds when different users arrive together", async () => {
    const ids = await Promise.all(Array.from({ length: 6 }, newUserId));

    await Promise.all(ids.map((userId) => reserve(userId, small)));

    expect(await db.usageEvent.count()).toBe(3);
  });

  test("warns when it is nearly reached", async () => {
    const near = { ...limit, appMax: 5 };
    for (let call = 0; call < 3; call += 1) await reserve(await newUserId(), near);
    expect(logged).not.toContain("app usage near its limit");

    await reserve(await newUserId(), near);

    expect(logged).toContain("app usage near its limit");
  });
});

describe("recording what a call used", () => {
  test("fills in the reserved row", async () => {
    const userId = await newUserId();
    const id = await reservedId(userId);

    await recordUsage(userId, id, used);

    const [row] = await rowsOf(userId);
    expect(row).toMatchObject({
      inputTokens: 8_000,
      outputTokens: 2_000,
      cacheReadTokens: 10,
      cacheWriteTokens: 20,
    });
    expect(row.costUsd.toNumber()).toBe(0.0018);
  });

  test("cannot write to another user's row", async () => {
    const owner = await newUserId();
    const other = await newUserId();
    const id = await reservedId(owner);

    await expect(recordUsage(other, id, used)).rejects.toThrow(/usage row/);

    const [row] = await rowsOf(owner);
    expect(row.inputTokens).toBe(0);
  });
});
