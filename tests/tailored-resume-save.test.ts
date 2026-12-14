import { afterAll, describe, expect, test } from "vitest";
import { db } from "@/lib/db/client";
import { getProfile } from "@/lib/db/profile";
import { createTailoredResume, getTailoredResume } from "@/lib/db/resumes";
import { profileSchema } from "@/lib/profile/schema";
import type { ProposedChange } from "@/lib/tailoring/changes";
import { createUserWithData } from "./factories";

afterAll(async () => {
  await db.user.deleteMany();
  await db.$disconnect();
});

const snapshot = profileSchema.parse({
  version: 1,
  contact: { fullName: "Sam Rivera", email: "" },
  skills: [{ id: "k1", name: "Ticketing" }],
});

const change = (after: string): ProposedChange => ({
  kind: "REWRITE",
  targetId: "b1",
  before: "Responsible for releases",
  after,
  reason: "The post asks for release coordination",
  sourceIds: ["b1"],
  flag: null,
});

const tailored = {
  snapshot,
  result: {
    rewrites: [],
    bulletOrders: [],
    skillOrder: { ids: [], reason: "" },
    projectOrder: { ids: [], reason: "" },
  },
  model: "test-model",
  changes: [change("Coordinated releases"), change("Owned releases")],
  usesFreeResume: false,
};

describe("createTailoredResume", () => {
  test("saves the snapshot and the changes in order under the job", async () => {
    const { user, job } = await createUserWithData();

    const id = await createTailoredResume(user.id, job.id, tailored);

    const saved = await getTailoredResume(user.id, id ?? "");
    expect(saved?.jobId).toBe(job.id);
    expect(saved?.profileSnapshot).toEqual(snapshot);
    expect(saved?.changes.map((row) => [row.position, row.after])).toEqual([
      [0, "Coordinated releases"],
      [1, "Owned releases"],
    ]);
    expect(saved?.changes[0]).toMatchObject({
      kind: "REWRITE",
      targetId: "b1",
      decision: "PENDING",
    });
  });

  test("saves a reply holding characters the database cannot store", async () => {
    const { user, job } = await createUserWithData();
    const result = {
      ...tailored.result,
      skillOrder: { ids: [], reason: "Null\u0000 and half \ud800" },
    };

    const id = await createTailoredResume(user.id, job.id, {
      ...tailored,
      result,
    });

    const saved = await getTailoredResume(user.id, id ?? "");
    expect(saved?.result).toMatchObject({
      skillOrder: { reason: "Null and half \ufffd" },
    });
  });

  test("leaves the base profile unchanged", async () => {
    const { user, job } = await createUserWithData();
    const before = await getProfile(user.id);

    await createTailoredResume(user.id, job.id, tailored);

    expect(await getProfile(user.id)).toEqual(before);
  });

  test("writes nothing under another user's job", async () => {
    const owner = await createUserWithData();
    const other = await createUserWithData();

    const id = await createTailoredResume(other.user.id, owner.job.id, tailored);

    expect(id).toBeNull();
    expect(
      await db.tailoredResume.count({ where: { jobId: owner.job.id } }),
    ).toBe(1);
  });
});
