import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { GET } from "@/app/api/cron/erase-quota-keys/route";
import { db } from "@/lib/db/client";
import vercel from "@/vercel.json";
import { createUserWithData } from "./factories";

const SECRET = "made-up-cron-secret-long-enough";
const DAY_MS = 24 * 60 * 60 * 1000;

const call = (authorization?: string) =>
  GET(
    new Request("http://localhost:3000/api/cron/erase-quota-keys", {
      headers: authorization ? { authorization } : {},
    }),
  );

async function rowAged(ageMs: number): Promise<string> {
  const { user } = await createUserWithData();
  const row = await db.usageEvent.create({
    data: {
      userId: user.id,
      quotaKey: "made-up-key",
      purpose: "import",
      model: "test-model",
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
      createdAt: new Date(Date.now() - ageMs),
    },
  });
  return row.id;
}

const keyOf = async (id: string) =>
  (await db.usageEvent.findUniqueOrThrow({ where: { id } })).quotaKey;

beforeEach(async () => {
  await db.freeAnalysis.deleteMany();
  vi.stubEnv("CRON_SECRET", SECRET);
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

afterAll(async () => {
  await db.usageEvent.deleteMany();
  await db.user.deleteMany();
  await db.$disconnect();
});

describe("the daily cleanup", () => {
  test("erases the keys that are over a day old, and no others", async () => {
    const old = await rowAged(DAY_MS + 1000);
    const recent = await rowAged(1000);

    const response = await call(`Bearer ${SECRET}`);

    expect(response.status).toBe(200);
    expect(await keyOf(old)).toBeNull();
    expect(await keyOf(recent)).toBe("made-up-key");
  });

  test("erases free-analysis records over 24 months old", async () => {
    const usedAt = new Date(Date.now() - 800 * DAY_MS);
    await db.freeAnalysis.create({ data: { emailKey: "old-made-up", usedAt } });

    await call(`Bearer ${SECRET}`);

    expect(await db.freeAnalysis.count()).toBe(0);
  });

  test("still erases the keys when the other erase fails", async () => {
    vi.spyOn(db.freeAnalysis, "deleteMany").mockRejectedValueOnce(
      new Error("down"),
    );
    const old = await rowAged(DAY_MS + 1000);

    const response = await call(`Bearer ${SECRET}`);

    expect(response.status).toBe(500);
    expect(await keyOf(old)).toBeNull();
  });

  test("erases expired sessions, which hold an IP address", async () => {
    const { user } = await createUserWithData();
    await db.session.create({
      data: {
        id: "expired-session",
        userId: user.id,
        token: "expired-made-up-token",
        expiresAt: new Date(Date.now() - 1000),
        ipAddress: "203.0.113.7",
      },
    });

    await call(`Bearer ${SECRET}`);

    const left = await db.session.findMany({ where: { userId: user.id } });
    expect(left.map((session) => session.id)).not.toContain("expired-session");
    expect(left).toHaveLength(1);
  });

  test("erases request counts that are over a day old", async () => {
    const counted = (id: string, ageMs: number) =>
      db.rateLimit.create({
        data: {
          id,
          key: `203.0.113.7|/${id}`,
          count: 1,
          lastRequest: BigInt(Date.now() - ageMs),
        },
      });
    await db.rateLimit.deleteMany();
    await counted("old", DAY_MS + 1000);
    await counted("recent", 1000);

    await call(`Bearer ${SECRET}`);

    const left = await db.rateLimit.findMany();
    expect(left.map((row) => row.id)).toEqual(["recent"]);
  });

  test("says so when old sign-in records are not erased", async () => {
    vi.spyOn(db.session, "deleteMany").mockRejectedValueOnce(new Error("down"));

    expect((await call(`Bearer ${SECRET}`)).status).toBe(500);
  });

  test.each([
    ["no secret", undefined],
    ["the wrong secret", "Bearer not-the-secret"],
    ["the secret without Bearer", SECRET],
  ])("is refused with %s", async (_, authorization) => {
    const old = await rowAged(DAY_MS + 1000);

    const response = await call(authorization);

    expect(response.status).toBe(401);
    expect(await keyOf(old)).toBe("made-up-key");
  });

  test("is refused when the server has no secret", async () => {
    vi.stubEnv("CRON_SECRET", "");

    expect((await call("Bearer ")).status).toBe(401);
  });

  test("says so when the erase fails", async () => {
    vi.spyOn(db.usageEvent, "updateMany").mockRejectedValue(new Error("down"));

    expect((await call(`Bearer ${SECRET}`)).status).toBe(500);
  });

  test("runs once a day, which the free Vercel plan allows", () => {
    expect(vercel.crons).toEqual([
      { path: "/api/cron/erase-quota-keys", schedule: "0 3 * * *" },
    ]);
  });
});
