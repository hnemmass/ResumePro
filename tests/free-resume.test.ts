import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { deleteUser } from "@/lib/db/account";
import { db } from "@/lib/db/client";
import {
  eraseExpiredFreeResumes,
  FreeResumeUsedError,
  freeResumeUsed,
} from "@/lib/db/free-resume";
import { createTailoredResume } from "@/lib/db/resumes";
import { profileSchema } from "@/lib/profile/schema";
import type { ProposedChange } from "@/lib/tailoring/changes";
import { createUserWithData } from "./factories";

const change: ProposedChange = {
  kind: "REWRITE",
  targetId: "b1",
  before: "Responsible for releases",
  after: "Coordinated releases",
  reason: "The post asks for release coordination",
  sourceIds: ["b1"],
  flag: null,
};

const tailored = {
  snapshot: profileSchema.parse({
    version: 1,
    contact: { fullName: "Sam Rivera", email: "" },
  }),
  result: {
    rewrites: [],
    bulletOrders: [],
    skillOrder: { ids: [], reason: "" },
    projectOrder: { ids: [], reason: "" },
  },
  model: "test-model",
  changes: [change],
  usesFreeResume: true,
};

/** Each user gets one job and one resume from the factory. */
const resumesOf = (userId: string) =>
  db.tailoredResume.count({ where: { job: { userId } } });

async function userWithEmail(email: string) {
  const data = await createUserWithData();
  await db.user.update({ where: { id: data.user.id }, data: { email } });
  return data;
}

beforeEach(async () => {
  vi.stubEnv("FREE_RESUME_SECRET", "made-up-free-resume-secret-for-tests");
  await db.freeResume.deleteMany();
  await db.user.deleteMany();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

afterAll(async () => {
  await db.freeResume.deleteMany();
  await db.usageEvent.deleteMany();
  await db.user.deleteMany();
  await db.$disconnect();
});

describe("the free resume", () => {
  test("is unused until a tailoring is saved, and used after", async () => {
    const { user, job } = await createUserWithData();
    expect(await freeResumeUsed(user.id)).toBe(false);

    await createTailoredResume(user.id, job.id, tailored);

    expect(await freeResumeUsed(user.id)).toBe(true);
  });

  test("keeps a scrambled address, never the address itself", async () => {
    const { user, job } = await userWithEmail("sam@example.test");

    await createTailoredResume(user.id, job.id, tailored);

    const [row] = await db.freeResume.findMany();
    expect(row.emailKey).toMatch(/^[0-9a-f]{64}$/);
  });

  test("refuses a second resume and saves nothing", async () => {
    const { user, job } = await createUserWithData();
    await createTailoredResume(user.id, job.id, tailored);

    const second = createTailoredResume(user.id, job.id, tailored);

    await expect(second).rejects.toThrow(FreeResumeUsedError);
    expect(await resumesOf(user.id)).toBe(2);
  });

  test("gives one resume to two requests arriving together", async () => {
    const { user, job } = await createUserWithData();

    const results = await Promise.allSettled([
      createTailoredResume(user.id, job.id, tailored),
      createTailoredResume(user.id, job.id, tailored),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
    expect(await resumesOf(user.id)).toBe(2);
  });

  test("stays used after deleting the account and signing up again", async () => {
    const first = await userWithEmail("samrivera@gmail.com");
    await createTailoredResume(first.user.id, first.job.id, tailored);
    await deleteUser(first.user.id);

    // The same inbox, written another way.
    const again = await userWithEmail("Sam.Rivera+new@googlemail.com");

    expect(await freeResumeUsed(again.user.id)).toBe(true);
    await expect(
      createTailoredResume(again.user.id, again.job.id, tailored),
    ).rejects.toThrow(FreeResumeUsedError);
  });

  test("is not spent by a tailoring with no changes", async () => {
    const { user, job } = await createUserWithData();

    await createTailoredResume(user.id, job.id, { ...tailored, changes: [] });

    expect(await freeResumeUsed(user.id)).toBe(false);
  });

  test("is not spent by a save that fails", async () => {
    const { user, job } = await createUserWithData();
    const broken = { ...change, sourceIds: null as unknown as string[] };

    const save = createTailoredResume(user.id, job.id, {
      ...tailored,
      changes: [broken],
    });

    await expect(save).rejects.toThrow();
    expect(await freeResumeUsed(user.id)).toBe(false);
  });

  test("is not spent under another user's job", async () => {
    const owner = await createUserWithData();
    const other = await createUserWithData();

    await createTailoredResume(other.user.id, owner.job.id, tailored);

    expect(await freeResumeUsed(other.user.id)).toBe(false);
  });

  test("is not spent by someone with no free-resume limit", async () => {
    const { user, job } = await createUserWithData();
    vi.stubEnv("FREE_RESUME_SECRET", "");

    await createTailoredResume(user.id, job.id, {
      ...tailored,
      usesFreeResume: false,
    });

    expect(await db.freeResume.count()).toBe(0);
  });

  test("saves nothing when the server has no secret to scramble with", async () => {
    const { user, job } = await createUserWithData();
    vi.stubEnv("FREE_RESUME_SECRET", "");

    const save = createTailoredResume(user.id, job.id, tailored);

    await expect(save).rejects.toThrow(/FREE_RESUME_SECRET/);
    expect(await resumesOf(user.id)).toBe(1);
  });
});

describe("eraseExpiredFreeResumes", () => {
  const monthsAgo = (months: number) => {
    const date = new Date();
    date.setUTCMonth(date.getUTCMonth() - months);
    return date;
  };

  const record = (usedAt: Date) =>
    db.freeResume.create({ data: { emailKey: randomUUID(), usedAt } });

  test("erases the records over 24 months old, and no others", async () => {
    await record(monthsAgo(25));
    const recent = await record(monthsAgo(23));

    expect(await eraseExpiredFreeResumes()).toBe(true);

    expect(await db.freeResume.findMany()).toEqual([recent]);
  });

  test("says so when the erase fails", async () => {
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    vi.spyOn(db.freeResume, "deleteMany").mockRejectedValueOnce(
      new Error("down"),
    );

    expect(await eraseExpiredFreeResumes()).toBe(false);
  });
});
