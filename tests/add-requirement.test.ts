import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { addRequirementAction } from "@/app/jobs/actions";
import { db } from "@/lib/db/client";
import * as jobsDb from "@/lib/db/jobs";
import { createJob } from "@/lib/db/jobs";
import * as profileDb from "@/lib/db/profile";
import { getProfile, saveProfile } from "@/lib/db/profile";
import { analysisSchema } from "@/lib/job/schema";
import { profileSchema } from "@/lib/profile/schema";

const current = vi.hoisted(() => ({
  user: null as { id: string; email: string; emailVerified: boolean } | null,
}));
const { revalidatePath } = vi.hoisted(() => ({ revalidatePath: vi.fn() }));

vi.mock("@/lib/auth/require-user", () => ({
  getCurrentUser: async () => current.user,
}));
vi.mock("next/cache", () => ({ revalidatePath }));

const POST = `Contoso is hiring a project coordinator. ${"You will run releases. ".repeat(12)}`;

const profile = profileSchema.parse({
  version: 1,
  contact: { fullName: "Sam Rivera", email: "sam@example.test" },
  skills: [{ id: "k1", name: "Scheduling" }],
});

const analysis = analysisSchema.parse({
  version: 1,
  requirements: [
    { id: "r1", text: "Scheduling", importance: "must", status: "met", sourceIds: ["k1"] },
    { id: "r2", text: "Budget tracking", importance: "nice", status: "missing", sourceIds: [] },
  ],
});

async function signedInWithJob({ withProfile = true } = {}) {
  const id = randomUUID();
  await db.user.create({ data: { id, name: "Sam", email: `${id}@example.test` } });
  if (withProfile) await saveProfile(id, profile, null);
  const jobId = await createJob(
    id,
    { title: "Project coordinator", company: "Contoso", postText: POST, analysis },
    { usesFreeAnalysis: false },
  );
  current.user = { id, email: `${id}@example.test`, emailVerified: true };
  return { userId: id, jobId };
}

const add = (jobId: string, requirementId = "r2", name = "Budget tracking", ownerId = current.user?.id) =>
  addRequirementAction(jobId, requirementId, name, ownerId);

async function requirementOf(jobId: string, requirementId: string) {
  const job = await db.job.findUniqueOrThrow({ where: { id: jobId } });
  return analysisSchema.parse(job.analysis).requirements.find(({ id }) => id === requirementId);
}

beforeEach(() => {
  current.user = null;
  revalidatePath.mockReset();
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
});

afterEach(() => vi.restoreAllMocks());

afterAll(async () => {
  await db.user.deleteMany();
  await db.$disconnect();
});

describe("addRequirementAction", () => {
  test("adds the skill to the profile and marks the requirement met by it", async () => {
    const { userId, jobId } = await signedInWithJob();

    const result = await add(jobId, "r2", "  Budget tracking ");

    expect(result).toEqual({ status: "added", name: "Budget tracking" });
    const saved = await getProfile(userId);
    const skill = saved?.data.skills.find(({ name }) => name === "Budget tracking");
    expect(skill).toBeDefined();
    expect(await requirementOf(jobId, "r2")).toMatchObject({
      status: "met",
      sourceIds: [skill!.id],
    });
    expect(revalidatePath).toHaveBeenCalledWith(`/jobs/${jobId}`);
  });

  test("keeps the name the person typed, not the post's", async () => {
    const { userId, jobId } = await signedInWithJob();

    await add(jobId, "r2", "Budgets");

    const saved = await getProfile(userId);
    expect(saved?.data.skills.map(({ name }) => name)).toEqual(["Scheduling", "Budgets"]);
  });

  test("points at a skill already there instead of adding it twice", async () => {
    const { userId, jobId } = await signedInWithJob();

    await add(jobId, "r2", "scheduling");

    const saved = await getProfile(userId);
    expect(saved?.data.skills).toEqual([{ id: "k1", name: "Scheduling" }]);
    expect(await requirementOf(jobId, "r2")).toMatchObject({ status: "met", sourceIds: ["k1"] });
  });

  test("starts a profile for someone who has none yet", async () => {
    const { userId, jobId } = await signedInWithJob({ withProfile: false });

    const result = await add(jobId);

    expect(result.status).toBe("added");
    expect((await getProfile(userId))?.data.skills.map(({ name }) => name)).toEqual([
      "Budget tracking",
    ]);
  });

  test.each([
    ["signed out", async (jobId: string) => {
      current.user = null;
      return add(jobId);
    }],
    ["from another account's screen", async (jobId: string) => add(jobId, "r2", "Budget tracking", "someone-else")],
    ["with an empty name", async (jobId: string) => add(jobId, "r2", "   ")],
    ["with a name that is too long", async (jobId: string) => add(jobId, "r2", "x".repeat(201))],
    ["for a requirement that isn't in the job", async (jobId: string) => add(jobId, "nope")],
    ["for a requirement already met", async (jobId: string) => add(jobId, "r1", "Calendars")],
  ])("changes nothing %s", async (_case, call) => {
    const { userId, jobId } = await signedInWithJob();

    const result = await call(jobId);

    expect(result.status).toBe("failed");
    expect((await getProfile(userId))?.data).toEqual(profile);
    expect(await requirementOf(jobId, "r2")).toMatchObject({ status: "missing", sourceIds: [] });
  });

  test("changes nothing in someone else's job", async () => {
    const other = await signedInWithJob();
    await signedInWithJob();

    const result = await add(other.jobId);

    expect(result.status).toBe("failed");
    expect(await requirementOf(other.jobId, "r2")).toMatchObject({ status: "missing" });
  });

  test("says so when the profile changed in another tab meanwhile", async () => {
    const { jobId } = await signedInWithJob();
    vi.spyOn(profileDb, "saveProfile").mockResolvedValueOnce({ status: "conflict" });

    const result = await add(jobId);

    expect(result).toEqual({ status: "failed", error: expect.stringContaining("changed somewhere else") });
    expect(await requirementOf(jobId, "r2")).toMatchObject({ status: "missing" });
  });

  test("answers instead of throwing when the database fails", async () => {
    const { jobId } = await signedInWithJob();
    vi.spyOn(jobsDb, "linkRequirement").mockRejectedValueOnce(new Error("down"));

    const result = await add(jobId);

    expect(result).toEqual({ status: "failed", error: "We couldn't add it to your profile. Try again." });
  });

  test("adds a requirement shown as unclear because its source was removed", async () => {
    const { userId, jobId } = await signedInWithJob();
    const stored = await getProfile(userId);
    await saveProfile(userId, { ...profile, skills: [] }, stored!.updatedAt);

    const result = await add(jobId, "r1", "Scheduling");

    expect(result.status).toBe("added");
    const skill = (await getProfile(userId))!.data.skills[0];
    expect(await requirementOf(jobId, "r1")).toMatchObject({ status: "met", sourceIds: [skill.id] });
  });

  test("refuses a skill past the most a profile can hold", async () => {
    const { userId, jobId } = await signedInWithJob();
    const stored = await getProfile(userId);
    const full = Array.from({ length: 100 }, (_, n) => ({ id: `s${n}`, name: `Skill ${n}` }));
    await saveProfile(userId, { ...profile, skills: full }, stored!.updatedAt);

    const result = await add(jobId);

    expect(result).toEqual({ status: "failed", error: expect.stringContaining("most skills") });
    expect((await getProfile(userId))!.data.skills).toHaveLength(100);
  });

  test("keeps a newer analysis saved while the skill was being added", async () => {
    const { userId, jobId } = await signedInWithJob();
    const newer = analysisSchema.parse({ ...analysis, requirements: [analysis.requirements[1]] });
    const spy = vi.spyOn(profileDb, "saveProfile").mockImplementationOnce(async (...args) => {
      // Another tab analyses the job again in between.
      await db.job.update({ where: { id: jobId }, data: { analysis: newer } });
      spy.mockRestore();
      return saveProfile(...args);
    });

    const result = await add(jobId);

    expect(result).toEqual({ status: "failed", error: expect.stringContaining("is in your profile now") });
    const job = await db.job.findUniqueOrThrow({ where: { id: jobId } });
    expect(job.analysis).toEqual(newer);
    expect((await getProfile(userId))!.data.skills.map(({ name }) => name)).toContain("Budget tracking");
  });
});
