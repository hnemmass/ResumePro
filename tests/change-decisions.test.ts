import { afterAll, describe, expect, test } from "vitest";
import { db } from "@/lib/db/client";
import {
  acceptAllChanges,
  getChangeDecisions,
  setChangeDecision,
} from "@/lib/db/resumes";
import { createUserWithData } from "./factories";

afterAll(async () => {
  await db.user.deleteMany();
  await db.$disconnect();
});

type Row = { decision?: "PENDING" | "ACCEPTED" | "REJECTED"; flag?: string };

/** A version with one change for each row. */
async function versionWith(...rows: Row[]) {
  const { user, job, resume } = await createUserWithData();
  await db.change.deleteMany({ where: { tailoredResumeId: resume.id } });
  await db.change.createMany({
    data: rows.map((row, position) => ({
      tailoredResumeId: resume.id,
      position,
      kind: "REWRITE" as const,
      targetId: `b${position}`,
      before: "Before",
      after: "After",
      reason: "Reason",
      sourceIds: [`b${position}`],
      ...row,
    })),
  });
  const changes = await db.change.findMany({
    where: { tailoredResumeId: resume.id },
    orderBy: { position: "asc" },
  });
  return { userId: user.id, jobId: job.id, resumeId: resume.id, changes };
}

const decisions = async (resumeId: string) => {
  const rows = await db.change.findMany({
    where: { tailoredResumeId: resumeId },
    orderBy: { position: "asc" },
  });
  return rows.map((row) => row.decision);
};

describe("setChangeDecision", () => {
  test("saves accept, reject and undo on that change only", async () => {
    const { userId, resumeId, changes } = await versionWith({}, {});

    for (const decision of ["ACCEPTED", "REJECTED", "PENDING"] as const) {
      expect(await setChangeDecision(userId, changes[0].id, decision)).toBe(true);
      expect(await decisions(resumeId)).toEqual([decision, "PENDING"]);
    }
  });

  test("lets a flagged change be accepted by itself", async () => {
    const { userId, resumeId, changes } = await versionWith({ flag: "New number: 40" });

    await setChangeDecision(userId, changes[0].id, "ACCEPTED");

    expect(await decisions(resumeId)).toEqual(["ACCEPTED"]);
  });

  test("refuses another user's change", async () => {
    const { resumeId, changes } = await versionWith({});
    const { user: other } = await createUserWithData();

    expect(await setChangeDecision(other.id, changes[0].id, "ACCEPTED")).toBe(false);
    expect(await decisions(resumeId)).toEqual(["PENDING"]);
  });

  test("refuses an empty id rather than matching every change", async () => {
    const { userId } = await versionWith({});

    await expect(setChangeDecision(userId, "", "ACCEPTED")).rejects.toThrow("changeId");
    await expect(setChangeDecision("", "c1", "ACCEPTED")).rejects.toThrow("userId");
  });
});

describe("acceptAllChanges", () => {
  const ids = (changes: { id: string }[]) => changes.map((change) => change.id);

  test("accepts what is pending, but no flagged or rejected change", async () => {
    const { userId, resumeId, changes } = await versionWith(
      {},
      { flag: "New number: 40" },
      { decision: "REJECTED" },
      {},
    );

    expect(await acceptAllChanges(userId, resumeId, ids(changes))).toBe(2);
    expect(await decisions(resumeId)).toEqual([
      "ACCEPTED",
      "PENDING",
      "REJECTED",
      "ACCEPTED",
    ]);
  });

  test("accepts nothing the screen did not list as open", async () => {
    const { userId, resumeId, changes } = await versionWith({}, {});

    await acceptAllChanges(userId, resumeId, [changes[1].id]);

    expect(await decisions(resumeId)).toEqual(["PENDING", "ACCEPTED"]);
  });

  test("changes nothing on another user's version", async () => {
    const { resumeId, changes } = await versionWith({});
    const { user: other } = await createUserWithData();

    expect(await acceptAllChanges(other.id, resumeId, ids(changes))).toBe(0);
    expect(await decisions(resumeId)).toEqual(["PENDING"]);
  });

  test("refuses an empty id", async () => {
    const { userId } = await versionWith({});

    await expect(acceptAllChanges(userId, "", ["c1"])).rejects.toThrow("resumeId");
  });
});

describe("getChangeDecisions", () => {
  test("gives each change's saved decision, to its owner only", async () => {
    const { userId, resumeId, changes } = await versionWith({ decision: "REJECTED" });
    const { user: other } = await createUserWithData();

    expect(await getChangeDecisions(userId, resumeId)).toEqual({
      [changes[0].id]: "REJECTED",
    });
    expect(await getChangeDecisions(other.id, resumeId)).toEqual({});
  });
});
