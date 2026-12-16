import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { deleteUser } from "@/lib/db/account";
import { db } from "@/lib/db/client";
import {
  eraseExpiredFreeAnalyses,
  FreeAnalysisUsedError,
  freeAnalysisUsed,
} from "@/lib/db/free-analysis";
import { createJob, saveAnalysis } from "@/lib/db/jobs";
import type { Analysis } from "@/lib/job/schema";
import { createUserWithData } from "./factories";

const analysis: Analysis = { version: 1, requirements: [] };
const newJob = {
  title: "Project coordinator",
  company: "Contoso",
  postText: "Coordinate releases.",
  analysis,
};
const free = { usesFreeAnalysis: true };

/** Each user gets one job from the factory. */
const jobsOf = (userId: string) => db.job.count({ where: { userId } });

async function userWithEmail(email: string) {
  const data = await createUserWithData();
  await db.user.update({ where: { id: data.user.id }, data: { email } });
  return data;
}

beforeEach(async () => {
  vi.stubEnv("FREE_RESUME_SECRET", "made-up-free-resume-secret-for-tests");
  await db.freeAnalysis.deleteMany();
  await db.user.deleteMany();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

afterAll(async () => {
  await db.freeAnalysis.deleteMany();
  await db.usageEvent.deleteMany();
  await db.user.deleteMany();
  await db.$disconnect();
});

describe("the free analysis", () => {
  test("is unused until a job is saved, and used after", async () => {
    const { user } = await createUserWithData();
    expect(await freeAnalysisUsed(user.id)).toBe(false);

    await createJob(user.id, newJob, free);

    expect(await freeAnalysisUsed(user.id)).toBe(true);
  });

  test("keeps a scrambled address, never the address itself", async () => {
    const { user } = await userWithEmail("sam@example.test");

    await createJob(user.id, newJob, free);

    const [row] = await db.freeAnalysis.findMany();
    expect(row.emailKey).toMatch(/^[0-9a-f]{64}$/);
  });

  test("refuses a second job and saves nothing", async () => {
    const { user } = await createUserWithData();
    await createJob(user.id, newJob, free);

    const second = createJob(user.id, newJob, free);

    await expect(second).rejects.toThrow(FreeAnalysisUsedError);
    expect(await jobsOf(user.id)).toBe(2);
  });

  test("gives one analysis to two requests arriving together", async () => {
    const { user } = await createUserWithData();

    const results = await Promise.allSettled([
      createJob(user.id, newJob, free),
      createJob(user.id, newJob, free),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await jobsOf(user.id)).toBe(2);
  });

  test("stays used after deleting the account and signing up again", async () => {
    const first = await userWithEmail("samrivera@gmail.com");
    await createJob(first.user.id, newJob, free);
    await deleteUser(first.user.id);

    // The same inbox, written another way.
    const again = await userWithEmail("Sam.Rivera+new@googlemail.com");

    expect(await freeAnalysisUsed(again.user.id)).toBe(true);
    await expect(createJob(again.user.id, newJob, free)).rejects.toThrow(
      FreeAnalysisUsedError,
    );
  });

  test("is spent by analysing a saved job again, and only once", async () => {
    const { user, job } = await createUserWithData();
    await saveAnalysis(user.id, job.id, analysis, free);

    const second = saveAnalysis(user.id, job.id, {
      version: 1,
      requirements: [
        { id: "r1", text: "Jira", importance: "nice", status: "missing", sourceIds: [] },
      ],
    }, free);

    await expect(second).rejects.toThrow(FreeAnalysisUsedError);
    const saved = await db.job.findUniqueOrThrow({ where: { id: job.id } });
    expect(saved.analysis).toEqual(analysis);
  });

  test("is not spent under another user's job", async () => {
    const owner = await createUserWithData();
    const other = await createUserWithData();

    await saveAnalysis(other.user.id, owner.job.id, analysis, free);

    expect(await freeAnalysisUsed(other.user.id)).toBe(false);
  });

  test("is not spent by a save that fails", async () => {
    const { user } = await createUserWithData();
    const broken = { ...newJob, title: null as unknown as string };

    await expect(createJob(user.id, broken, free)).rejects.toThrow();

    expect(await freeAnalysisUsed(user.id)).toBe(false);
  });

  test("is not spent by someone who is not held to it", async () => {
    const { user } = await createUserWithData();
    vi.stubEnv("FREE_RESUME_SECRET", "");

    await createJob(user.id, newJob, { usesFreeAnalysis: false });

    expect(await db.freeAnalysis.count()).toBe(0);
  });

  test("saves nothing when the server has no secret to scramble with", async () => {
    const { user } = await createUserWithData();
    vi.stubEnv("FREE_RESUME_SECRET", "");

    const save = createJob(user.id, newJob, free);

    await expect(save).rejects.toThrow(/FREE_RESUME_SECRET/);
    expect(await jobsOf(user.id)).toBe(1);
  });
});

describe("eraseExpiredFreeAnalyses", () => {
  const monthsAgo = (months: number) => {
    const date = new Date();
    date.setUTCMonth(date.getUTCMonth() - months);
    return date;
  };

  const record = (usedAt: Date) =>
    db.freeAnalysis.create({ data: { emailKey: randomUUID(), usedAt } });

  test("erases the records over 24 months old, and no others", async () => {
    await record(monthsAgo(25));
    const recent = await record(monthsAgo(23));

    expect(await eraseExpiredFreeAnalyses()).toBe(true);

    expect(await db.freeAnalysis.findMany()).toEqual([recent]);
  });

  test("says so when the erase fails", async () => {
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    vi.spyOn(db.freeAnalysis, "deleteMany").mockRejectedValueOnce(new Error("down"));

    expect(await eraseExpiredFreeAnalyses()).toBe(false);
  });
});
