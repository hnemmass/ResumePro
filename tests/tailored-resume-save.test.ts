import { afterAll, describe, expect, test } from "vitest";
import { db } from "@/lib/db/client";
import { getProfile } from "@/lib/db/profile";
import {
  createTailoredResume,
  getLatestTailoredResume,
  getTailoredResume,
} from "@/lib/db/resumes";
import { profileSchema } from "@/lib/profile/schema";
import { tailoringReplySchema } from "@/lib/tailoring/schema";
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
  requirementIds: ["r1"],
});

const tailored = {
  snapshot,
  result: {
    rewrites: [],
    bulletOrders: [],
    skillOrder: { ids: [], reason: "", requirementIds: [] },
    projectOrder: { ids: [], reason: "", requirementIds: [] },
    shownIds: [],
  },
  model: "test-model",
  requirements: [
    {
      id: "r1",
      text: "Release coordination",
      importance: "must" as const,
      status: "met" as const,
      sourceIds: ["k1"],
    },
  ],
  shownIds: ["r1"],
  changes: [change("Coordinated releases"), change("Owned releases")],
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
      requirementIds: ["r1"],
    });
    expect(saved?.requirements).toEqual(tailored.requirements);
    expect(saved?.shownIds).toEqual(["r1"]);
  });

  test("saves a reply holding characters the database cannot store", async () => {
    const { user, job } = await createUserWithData();
    const result = {
      ...tailored.result,
      skillOrder: {
        ids: [],
        reason: "Null\u0000 and half \ud800",
        requirementIds: [],
      },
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

describe("getLatestTailoredResume", () => {
  test("gives the newest version of the job, with its changes in order", async () => {
    const { user, job } = await createUserWithData();
    await createTailoredResume(user.id, job.id, tailored);
    const newest = await createTailoredResume(user.id, job.id, tailored);

    const latest = await getLatestTailoredResume(user.id, job.id);

    expect(latest?.id).toBe(newest);
    expect(latest?.changes.map((row) => row.position)).toEqual([0, 1]);
  });

  test("gives nothing for another user's job", async () => {
    const { job } = await createUserWithData();
    const { user: other } = await createUserWithData();

    expect(await getLatestTailoredResume(other.id, job.id)).toBeNull();
  });
});

test("the reply's ids are made storable too", () => {
  const bad = "b1\u0000\ud800";
  const order = { ids: [bad], reason: "x", requirementIds: [bad] };
  const reply = tailoringReplySchema.parse({
    rewrites: [
      {
        targetId: bad,
        text: "x",
        sourceIds: [bad],
        reason: "x",
        requirementIds: [bad],
      },
    ],
    bulletOrders: [{ entryId: bad, ...order }],
    skillOrder: order,
    projectOrder: order,
    shownIds: [bad],
  });

  expect(JSON.stringify(reply)).not.toMatch(/\\u0000|\\ud800/);
});
