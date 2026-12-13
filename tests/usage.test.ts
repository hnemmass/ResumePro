import { afterAll, describe, expect, test } from "vitest";
import { db } from "@/lib/db/client";
import { recordUsage, reserveUsage } from "@/lib/db/usage";
import { createUserWithData } from "./factories";

const DAY_MS = 24 * 60 * 60 * 1000;
const limit = { max: 2, windowMs: DAY_MS };

async function newUserId(): Promise<string> {
  const { user } = await createUserWithData();
  // The factory's row would otherwise count.
  await db.usageEvent.deleteMany({ where: { userId: user.id } });
  return user.id;
}

const reserve = (userId: string, purpose: "import" = "import") =>
  reserveUsage({ userId, purpose, model: "test-model", limit });

const rowsOf = (userId: string) =>
  db.usageEvent.findMany({ where: { userId } });

afterAll(async () => {
  await db.user.deleteMany();
  await db.$disconnect();
});

describe("reserving a call", () => {
  test("writes a row with no cost yet", async () => {
    const userId = await newUserId();

    const id = await reserve(userId);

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

    expect(await reserve(userId)).toBeNull();
    expect(await rowsOf(userId)).toHaveLength(2);
  });

  test("holds the limit when calls arrive together", async () => {
    const userId = await newUserId();

    const ids = await Promise.all(
      Array.from({ length: 6 }, () => reserve(userId)),
    );

    expect(ids.filter(Boolean)).toHaveLength(2);
  });

  test("forgets calls older than the window", async () => {
    const userId = await newUserId();
    await reserve(userId);
    await reserve(userId);
    await db.usageEvent.updateMany({
      where: { userId },
      data: { createdAt: new Date(Date.now() - DAY_MS - 1000) },
    });

    expect(await reserve(userId)).not.toBeNull();
  });

  test("counts each user separately", async () => {
    const first = await newUserId();
    const second = await newUserId();
    await reserve(first);
    await reserve(first);

    expect(await reserve(second)).not.toBeNull();
  });

  test("refuses an empty user id", async () => {
    await expect(reserve("")).rejects.toThrow(/userId/);
  });
});

describe("recording what a call used", () => {
  const used = {
    inputTokens: 8_000,
    outputTokens: 2_000,
    cacheReadTokens: 10,
    cacheWriteTokens: 20,
    costUsd: 0.0018,
  };

  test("fills in the reserved row", async () => {
    const userId = await newUserId();
    const id = await reserve(userId);

    await recordUsage(userId, id!, used);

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
    const id = await reserve(owner);

    await expect(recordUsage(other, id!, used)).rejects.toThrow(/usage row/);

    const [row] = await rowsOf(owner);
    expect(row.inputTokens).toBe(0);
  });
});
