import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { analyzeJobAction, reanalyzeJobAction } from "@/app/jobs/actions";
import { db } from "@/lib/db/client";
import * as jobsDb from "@/lib/db/jobs";
import { saveProfile } from "@/lib/db/profile";
import { emptyProfile } from "@/lib/profile/empty";
import { profileSchema } from "@/lib/profile/schema";

const current = vi.hoisted(() => ({
  user: null as { id: string; email: string; emailVerified: boolean } | null,
}));
const { create, revalidatePath } = vi.hoisted(() => ({
  create: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth/require-user", () => ({
  getCurrentUser: async () => current.user,
}));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@anthropic-ai/sdk", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@anthropic-ai/sdk")>()),
  default: class {
    messages = { create, countTokens: async () => ({ input_tokens: 2_000 }) };
  },
}));

const POST = `Contoso is hiring a project coordinator. ${"You will run releases. ".repeat(12)}`;

const profile = profileSchema.parse({
  version: 1,
  contact: { fullName: "Sam Rivera", email: "sam@example.test" },
  skills: [{ id: "k1", name: "Ticketing" }],
});

function answers(overrides: object = {}) {
  const reply = {
    isJobPost: true,
    title: "Project coordinator",
    company: "Contoso",
    requirements: [
      { text: "Ticketing", importance: "must", status: "met", sourceIds: ["k1"] },
    ],
    ...overrides,
  };
  create.mockResolvedValue({
    id: "msg_1",
    stop_reason: "end_turn",
    content: [{ type: "text", text: JSON.stringify(reply) }],
    usage: { input_tokens: 2_000, output_tokens: 500 },
  });
}

/** `paid` puts the address on the list, so the free analysis does not apply. */
async function signedIn({ withProfile = true, paid = true } = {}) {
  const id = randomUUID();
  const email = `${id}@example.test`;
  await db.user.create({ data: { id, name: "Sam", email } });
  if (withProfile) await saveProfile(id, profile, null);
  vi.stubEnv("TAILOR_EMAILS", paid ? email : "");
  current.user = { id, email, emailVerified: true };
  // Every row counts towards the limit for the whole app.
  await db.usageEvent.deleteMany();
  return id;
}

const send = (input: object = {}, ownerId = current.user?.id) =>
  analyzeJobAction({ post: POST, title: "", company: "", ...input }, ownerId);

const jobsOf = (userId: string) => db.job.findMany({ where: { userId } });

async function savedJob() {
  answers();
  const result = await send();
  if (result.status !== "done") throw new Error(result.error);
  return result.jobId;
}

beforeEach(async () => {
  current.user = null;
  vi.stubEnv("FREE_RESUME_SECRET", "made-up-free-resume-secret-for-tests");
  await db.freeAnalysis.deleteMany();
  create.mockReset();
  revalidatePath.mockReset();
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

afterAll(async () => {
  await db.freeAnalysis.deleteMany();
  await db.user.deleteMany();
  await db.$disconnect();
});

describe("analyzeJobAction", () => {
  test("saves the job with its analysis", async () => {
    const userId = await signedIn();
    answers();

    const result = await send();

    const [job] = await jobsOf(userId);
    expect(result).toEqual({ status: "done", jobId: job.id });
    expect(job).toMatchObject({
      title: "Project coordinator",
      company: "Contoso",
      postText: POST.trim(),
      analysis: { version: 1 },
    });
    expect(revalidatePath).toHaveBeenCalledWith("/applications");
  });

  test("prefers the title and company the user typed", async () => {
    const userId = await signedIn();
    answers();

    await send({ title: " Lead\u0000 ", company: "Northwind" });

    const [job] = await jobsOf(userId);
    expect(job).toMatchObject({ title: "Lead", company: "Northwind" });
  });

  test.each([
    ["signed out", async () => send()],
    [
      "from another account's screen",
      async () => {
        await signedIn();
        return send({}, "someone-else");
      },
    ],
  ])("refuses a request %s", async (_case, call) => {
    const result = await call();

    expect(result.status).toBe("failed");
    expect(create).not.toHaveBeenCalled();
  });

  test.each([
    ["a short post", { post: "Hiring." }, /at least 200/],
    ["a huge post", { post: "a".repeat(20_001) }, /20,000/],
    ["input that is not text", { post: 5 }, /Reload/],
  ])("pays nothing for %s", async (_case, input, message) => {
    await signedIn();

    const result = await send(input);

    expect(result).toEqual({ status: "failed", error: expect.stringMatching(message) });
    expect(create).not.toHaveBeenCalled();
  });

  test("asks for a profile first", async () => {
    await signedIn({ withProfile: false });

    const result = await send();

    expect(result).toEqual({
      status: "failed",
      error: expect.stringMatching(/profile/i),
    });
    expect(create).not.toHaveBeenCalled();
  });

  test("saves nothing when the text is not a job post", async () => {
    const userId = await signedIn();
    answers({ isJobPost: false });

    const result = await send();

    expect(result).toEqual({
      status: "failed",
      error: expect.stringMatching(/job post/i),
    });
    expect(await jobsOf(userId)).toEqual([]);
  });

  test("says when the call fails, and saves nothing", async () => {
    const userId = await signedIn();
    create.mockRejectedValue(new Error("down"));

    const result = await send();

    expect(result).toEqual({
      status: "failed",
      error: "We couldn't analyse the job. Try again.",
    });
    expect(await jobsOf(userId)).toEqual([]);
  });

  test("logs a database failure without quoting the post", async () => {
    await signedIn();
    answers();
    vi.spyOn(jobsDb, "createJob").mockRejectedValue(new Error(POST));
    const written = vi.spyOn(process.stdout, "write").mockImplementation(() => true);

    const result = await send();

    expect(result).toEqual({
      status: "failed",
      error: "We couldn't analyse the job. Try again.",
    });
    expect(String(written.mock.calls)).toContain("job analysis failed");
    expect(String(written.mock.calls)).not.toContain("Contoso");
  });

  test("lists saved jobs without their posts", async () => {
    const userId = await signedIn();
    await savedJob();

    const [job] = await jobsDb.listJobs(userId);

    expect(Object.keys(job).sort()).toEqual([
      "company",
      "createdAt",
      "downloaded",
      "id",
      "left",
      "status",
      "title",
    ]);
  });

  test("stops a flood of tries", async () => {
    await signedIn();
    for (let i = 0; i < 10; i += 1) await send({ post: "short" });

    const result = await send();

    expect(result).toEqual({
      status: "failed",
      error: expect.stringMatching(/Wait a minute/),
    });
  });
});

describe("reanalyzeJobAction", () => {
  test("replaces the analysis of the same job", async () => {
    const userId = await signedIn();
    const jobId = await savedJob();
    answers({
      requirements: [
        { text: "Jira", importance: "nice", status: "missing", sourceIds: [] },
      ],
    });

    const result = await reanalyzeJobAction(jobId, userId);

    const jobs = await jobsOf(userId);
    expect(result).toEqual({ status: "done", jobId });
    expect(jobs).toHaveLength(1);
    expect(jobs[0].analysis).toMatchObject({ requirements: [{ text: "Jira" }] });
    expect(revalidatePath).toHaveBeenCalledWith(`/jobs/${jobId}`);
  });

  test("cannot reach another user's job", async () => {
    await signedIn();
    const theirs = await savedJob();
    const userId = await signedIn();
    create.mockReset();

    const result = await reanalyzeJobAction(theirs, userId);

    expect(result.status).toBe("failed");
    expect(create).not.toHaveBeenCalled();
  });

  test("keeps the old analysis when the profile is now blank", async () => {
    const userId = await signedIn();
    const jobId = await savedJob();
    await db.profile.update({
      where: { userId },
      data: { data: emptyProfile() },
    });

    const result = await reanalyzeJobAction(jobId, userId);

    expect(result.status).toBe("failed");
    const [job] = await jobsOf(userId);
    expect(job.analysis).toMatchObject({ requirements: [{ text: "Ticketing" }] });
  });
});

describe("the one free analysis", () => {
  const USED = { status: "failed", error: expect.stringMatching(/free analysis/) };

  test("allows one job, then pays for no more", async () => {
    const userId = await signedIn({ paid: false });
    await savedJob();
    create.mockClear();

    const result = await send();

    expect(result).toEqual(USED);
    expect(create).not.toHaveBeenCalled();
    expect(await jobsOf(userId)).toHaveLength(1);
  });

  test("redraws the screen that still offers it", async () => {
    await signedIn({ paid: false });
    await savedJob();
    revalidatePath.mockClear();

    await send();

    expect(revalidatePath).toHaveBeenCalledWith("/jobs", "layout");
  });

  test("does not allow analysing that job again", async () => {
    const userId = await signedIn({ paid: false });
    const jobId = await savedJob();
    create.mockClear();

    const result = await reanalyzeJobAction(jobId, userId);

    expect(result).toEqual(USED);
    expect(create).not.toHaveBeenCalled();
  });

  test("gives one job to two requests arriving together", async () => {
    const userId = await signedIn({ paid: false });
    answers();

    const results = await Promise.all([send(), send()]);

    expect(results.map((r) => r.status).sort()).toEqual(["done", "failed"]);
    expect(results).toContainEqual(USED);
    expect(await jobsOf(userId)).toHaveLength(1);
  });

  test.each([
    ["a text that is not a job post", () => answers({ isJobPost: false })],
    ["a failed call", () => create.mockRejectedValueOnce(new Error("down"))],
  ])("is not spent by %s", async (_case, arrange) => {
    await signedIn({ paid: false });
    arrange();
    expect((await send()).status).toBe("failed");
    answers();

    const result = await send();

    expect(result.status).toBe("done");
  });

  test("does not hold a listed address to it", async () => {
    const userId = await signedIn();
    await savedJob();

    await savedJob();

    expect(await jobsOf(userId)).toHaveLength(2);
    expect(await db.freeAnalysis.count({})).toBe(0);
  });
});
