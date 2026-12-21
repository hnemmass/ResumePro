import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { maxDuration, POST } from "@/app/api/jobs/[id]/tailor/route";
import { COUNT_TIMEOUT_MS, WRITING_TIMEOUT_MS } from "@/lib/ai/client";
import { FACT_CHECK_TIMEOUT_MS } from "@/lib/ai/fact-check";
import { OPUS } from "@/lib/ai/pricing";
import { grantAccess } from "@/lib/billing/access";
import { FAIR_USE_TAILORINGS } from "@/lib/billing/plans";
import { deleteUser } from "@/lib/db/account";
import { db } from "@/lib/db/client";
import { saveProfile } from "@/lib/db/profile";
import * as rateLimit from "@/lib/db/rate-limit";
import { profileSchema } from "@/lib/profile/schema";
import { createUserWithData } from "./factories";

type User = { id: string; email: string; emailVerified: boolean };

const current = vi.hoisted(() => ({ user: null as User | null }));
const { create, countTokens, stream, after } = vi.hoisted(() => ({
  create: vi.fn(),
  countTokens: vi.fn(),
  stream: vi.fn(),
  after: vi.fn(),
}));

// Only works inside a running Next.js server.
vi.mock("next/server", () => ({ after }));
// Session reading is covered by auth.test.ts; here only who is signed in matters.
vi.mock("@/lib/auth/require-user", () => ({
  getCurrentUser: async () => current.user,
}));
vi.mock("@anthropic-ai/sdk", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@anthropic-ai/sdk")>()),
  default: class {
    messages = { create, countTokens };
    beta = { messages: { stream } };
  },
}));

const ORIGIN = "http://localhost:3000";
const POSTING = `Contoso is hiring a project coordinator. ${"You will run releases. ".repeat(12)}`;

const profile = profileSchema.parse({
  version: 1,
  contact: { fullName: "Sam Rivera", email: "sam@example.test" },
  experience: [
    {
      id: "e1",
      title: "Operations coordinator",
      company: "Northwind",
      bullets: [{ id: "b1", text: "Ran weekly releases." }],
    },
  ],
});

const written = {
  rewrites: [
    {
      targetId: "b1",
      text: "Coordinated weekly releases.",
      sourceIds: ["b1"],
      reason: "Uses the post's word",
      requirementIds: ["r1", "made-up"],
    },
  ],
  bulletOrders: [],
  skillOrder: { ids: [], reason: "", requirementIds: [] },
  projectOrder: { ids: [], reason: "", requirementIds: [] },
  shownIds: ["r1", "r2"],
};

const message = (value: object, stopReason = "end_turn") => ({
  id: "msg_1",
  model: OPUS,
  stop_reason: stopReason,
  content: [{ type: "text", text: JSON.stringify(value) }],
  usage: { input_tokens: 9_000, output_tokens: 3_000 },
});

function writes(value: object, stopReason = "end_turn") {
  stream.mockReturnValue({
    on: vi.fn(),
    finalMessage: async () => message(value, stopReason),
  });
}

async function signedIn({ listed = true, verified = true, withProfile = true } = {}) {
  const { user, job } = await createUserWithData();
  await db.tailoredResume.deleteMany({ where: { jobId: job.id } });
  await db.job.update({ where: { id: job.id }, data: { postText: POSTING } });
  await db.profile.delete({ where: { userId: user.id } });
  if (withProfile) await saveProfile(user.id, profile, null);
  // Every row counts towards the limit for the whole app.
  await db.usageEvent.deleteMany();
  current.user = { id: user.id, email: user.email, emailVerified: verified };
  vi.stubEnv("TAILOR_EMAILS", listed ? user.email : "someone@example.test");
  return { userId: user.id, jobId: job.id };
}

function tailor(jobId: string, headers: Record<string, string> = {}) {
  const request = new Request(`${ORIGIN}/api/jobs/${jobId}/tailor`, {
    method: "POST",
    headers: {
      origin: ORIGIN,
      "x-profile-owner": current.user?.id ?? "",
      ...headers,
    },
  });
  return POST(request, { params: Promise.resolve({ id: jobId }) });
}

const resumesOf = (jobId: string) =>
  db.tailoredResume.findMany({ where: { jobId }, include: { changes: true } });

async function expectRefused(response: Response, status: number, says: RegExp) {
  expect(response.status).toBe(status);
  await expect(response.json()).resolves.toMatchObject({
    success: false,
    data: null,
    error: expect.stringMatching(says),
  });
}

function expectNothingPaid() {
  expect(countTokens).not.toHaveBeenCalled();
  expect(stream).not.toHaveBeenCalled();
  expect(create).not.toHaveBeenCalled();
}

/** What the code under test printed. */
let logged: string;

beforeEach(() => {
  current.user = null;
  logged = "";
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    logged += String(chunk);
    return true;
  });
  create.mockReset().mockResolvedValue(
    message({ checks: [{ targetId: "b1", supported: true, problem: "" }] }),
  );
  stream.mockReset();
  after.mockReset();
  countTokens.mockReset().mockResolvedValue({ input_tokens: 9_000 });
  writes(written);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

afterAll(async () => {
  await db.user.deleteMany();
  await db.$disconnect();
});

describe("who may tailor", () => {
  test("refuses someone signed out", async () => {
    await expectRefused(await tailor("any"), 401, /signed out/i);
    expectNothingPaid();
  });

  test("refuses another site's request", async () => {
    const { jobId } = await signedIn();

    const response = await tailor(jobId, { origin: "https://evil.test" });

    await expectRefused(response, 403, /reload/i);
    expectNothingPaid();
  });

  test("refuses a screen that belongs to another account", async () => {
    const { jobId } = await signedIn();

    const response = await tailor(jobId, { "x-profile-owner": randomUUID() });

    await expectRefused(response, 409, /different account/i);
    expectNothingPaid();
  });

  test.each([
    ["not on the list", { listed: false }],
    ["unverified", { verified: false }],
  ])("refuses an address that is %s, before anything is paid for", async (_, who) => {
    const { jobId } = await signedIn(who);

    await expectRefused(await tailor(jobId), 403, /paid plan/i);
    expectNothingPaid();
  });

  test("lets in someone with open paid access who is not on the list", async () => {
    const { userId } = await signedIn({ listed: false });
    await grantAccess({ userId, months: 1, by: "admin@example.test" });

    // Past the plan check: the job is the next thing looked at.
    await expectRefused(await tailor("missing-job"), 404, /no longer exists/i);
  });

  test("answers in its own words when the plan can't be read", async () => {
    const { jobId } = await signedIn({ listed: false });
    vi.spyOn(db.paidAccess, "findMany").mockRejectedValueOnce(new Error("connection lost"));

    const response = await tailor(jobId);

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toMatchObject({ success: false, data: null });
    expectNothingPaid();
  });

  test("refuses paid access that has ended", async () => {
    const { userId, jobId } = await signedIn({ listed: false });
    await db.paidAccess.create({
      data: {
        userId,
        source: "MANUAL",
        plan: "manual",
        startsAt: new Date(Date.now() - 60_000),
        endsAt: new Date(Date.now() - 1_000),
      },
    });

    await expectRefused(await tailor(jobId), 403, /paid plan/i);
    expectNothingPaid();
  });

  test("stops at the fair-use limit over 30 days, before anything is paid for", async () => {
    const { userId, jobId } = await signedIn();
    const twentyDaysAgo = new Date(Date.now() - 20 * 24 * 60 * 60 * 1000);
    await db.usageEvent.createMany({
      data: Array.from({ length: FAIR_USE_TAILORINGS }, () => ({
        userId,
        purpose: "tailoring",
        model: OPUS,
        inputTokens: 1,
        outputTokens: 1,
        costUsd: "0.01",
        createdAt: twentyDaysAgo,
      })),
    });

    await expectRefused(await tailor(jobId), 429, /fair-use limit/i);
    expectNothingPaid();
  });

  test("answers another user's job as missing", async () => {
    const { jobId } = await signedIn();
    await signedIn();

    await expectRefused(await tailor(jobId), 404, /no longer exists/i);
    expectNothingPaid();
    expect(await resumesOf(jobId)).toEqual([]);
  });

  test("stops a flood of tries before reading anything", async () => {
    const { jobId } = await signedIn();
    vi.spyOn(rateLimit, "withinLimit").mockResolvedValue(false);

    await expectRefused(await tailor(jobId), 429, /wait a minute/i);
    expectNothingPaid();
  });
});

describe("tailoring a job", () => {
  test("saves the version under the job and leaves the profile alone", async () => {
    const { userId, jobId } = await signedIn();

    const response = await tailor(jobId);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await response.json();
    const [saved] = await resumesOf(jobId);
    expect(body).toEqual({ success: true, data: { resumeId: saved.id }, error: null });
    expect(saved.model).toBe(OPUS);
    expect(saved.result).toEqual(written);
    expect(saved.changes).toMatchObject([
      { kind: "REWRITE", after: "Coordinated weekly releases.", flag: null },
    ]);
    const stored = await db.profile.findUniqueOrThrow({ where: { userId } });
    expect(stored.data).toEqual(profile);
    // Tailoring is paid only, so it spends no free allowance.
    expect(await db.freeAnalysis.count()).toBe(0);
  });

  test("keeps the job's requirements with the version, and what counts", async () => {
    const { jobId } = await signedIn();
    const requirement = { importance: "must", status: "met" };
    const analysis = {
      version: 1,
      requirements: [
        { ...requirement, id: "req-a", text: "Releases", sourceIds: ["b1", "gone"] },
        { ...requirement, id: "req-b", text: "Budgets", status: "missing", sourceIds: [] },
      ],
    };
    await db.job.update({ where: { id: jobId }, data: { analysis } });

    expect((await tailor(jobId)).status).toBe(200);

    const [saved] = await resumesOf(jobId);
    expect(saved.requirements).toEqual([
      { ...analysis.requirements[0], sourceIds: ["b1"] },
      analysis.requirements[1],
    ]);
    expect(saved.shownIds).toEqual(["req-a"]);
    expect(saved.changes[0].requirementIds).toEqual(["req-a"]);
  });

  test("saves no requirements when the profile they point at is gone", async () => {
    const { jobId } = await signedIn();
    const requirement = { importance: "must", status: "met", text: "Releases" };
    const analysis = {
      version: 1,
      requirements: [{ ...requirement, id: "req-a", sourceIds: ["replaced"] }],
    };
    await db.job.update({ where: { id: jobId }, data: { analysis } });

    expect((await tailor(jobId)).status).toBe(200);

    const [saved] = await resumesOf(jobId);
    expect(saved.requirements).toEqual([]);
    expect(saved.changes[0].requirementIds).toEqual([]);
  });

  test.each([
    ["no analysis", undefined],
    ["an analysis that cannot be read", { version: 0 }],
  ])("tailors a job with %s, crediting nothing", async (_, analysis) => {
    const { jobId } = await signedIn();
    await db.job.update({ where: { id: jobId }, data: { analysis } });

    expect((await tailor(jobId)).status).toBe(200);

    const [saved] = await resumesOf(jobId);
    expect(saved.requirements).toEqual([]);
    expect(saved.shownIds).toEqual([]);
    expect(saved.changes[0].requirementIds).toEqual([]);
  });

  test("lets the work finish and be saved if the browser goes away", async () => {
    const { jobId } = await signedIn();

    await tailor(jobId);

    expect(after).toHaveBeenCalledOnce();
  });

  test("has time for both calls", () => {
    const longest = COUNT_TIMEOUT_MS + WRITING_TIMEOUT_MS + FACT_CHECK_TIMEOUT_MS;
    expect(maxDuration * 1000).toBeGreaterThan(longest);
    expect(maxDuration).toBeLessThanOrEqual(300);
  });

  test("asks for something to tailor", async () => {
    const { jobId } = await signedIn({ withProfile: false });

    await expectRefused(await tailor(jobId), 422, /add your experience/i);
    expectNothingPaid();
  });

  test("says when the daily limit is used", async () => {
    const { userId, jobId } = await signedIn();
    const row = {
      userId,
      purpose: "tailoring",
      model: OPUS,
      inputTokens: 1,
      outputTokens: 1,
      costUsd: 0,
    };
    await db.usageEvent.createMany({ data: Array(3).fill(row) });

    await expectRefused(await tailor(jobId), 429, /3 tailorings/);
    expectNothingPaid();
  });

  test("saves nothing when the model declines", async () => {
    const { jobId } = await signedIn();
    writes(written, "refusal");

    await expectRefused(await tailor(jobId), 422, /couldn't tailor/i);
    expect(await resumesOf(jobId)).toEqual([]);
  });

  test("logs only the kind of an error saving a paid tailoring", async () => {
    const { jobId } = await signedIn();
    // Both calls are made and counted; saving the resume then fails.
    vi.spyOn(db.tailoredResume, "create").mockRejectedValueOnce(
      new Error("Northwind secret"),
    );

    await expectRefused(await tailor(jobId), 500, /try again/i);
    expect(stream).toHaveBeenCalled();
    expect(logged).toContain("tailoring failed");
    expect(logged).not.toContain("Northwind");
  });

  test("pays for one tailoring at a time", async () => {
    const { jobId } = await signedIn();
    let finish = () => {};
    const held = new Promise<void>((done) => (finish = done));
    stream.mockReturnValue({
      on: vi.fn(),
      finalMessage: async () => (await held, message(written)),
    });

    const first = tailor(jobId);
    await vi.waitFor(() => expect(stream).toHaveBeenCalled());
    await expectRefused(await tailor(jobId), 409, /already being written/i);
    finish();

    expect((await first).status).toBe(200);
    expect(stream).toHaveBeenCalledOnce();
  });

  test("can be run again after one that failed", async () => {
    const { jobId } = await signedIn();
    writes(written, "refusal");
    await tailor(jobId);
    writes(written);

    expect((await tailor(jobId)).status).toBe(200);
  });
});

test("deleting the account forgets its tailoring counts", async () => {
  const { userId } = await signedIn();
  const keys = [rateLimit.tailoringKey(userId), rateLimit.tailoringRunKey(userId)];
  for (const key of keys) await rateLimit.withinLimit(key, 1, 60_000);

  await deleteUser(userId);

  expect(await db.rateLimit.count({ where: { key: { in: keys } } })).toBe(0);
});
