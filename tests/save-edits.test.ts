import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, test, vi } from "vitest";
import { saveEditsAction } from "@/app/jobs/[id]/review/actions";
import { db } from "@/lib/db/client";
import { editsSaveKey } from "@/lib/db/rate-limit";
import { NO_EDITS, type Edits } from "@/lib/tailoring/edits";
import { createUserWithData } from "./factories";

const current = vi.hoisted(() => ({ user: null as { id: string } | null }));
const { revalidatePath } = vi.hoisted(() => ({ revalidatePath: vi.fn() }));

vi.mock("@/lib/auth/require-user", () => ({
  getCurrentUser: async () => current.user,
}));
vi.mock("next/cache", () => ({ revalidatePath }));

afterAll(async () => {
  await db.user.deleteMany();
  await db.$disconnect();
});

const snapshot = {
  version: 1,
  contact: { fullName: "Sam Rivera", email: "" },
  experience: [
    { id: "e1", title: "Coordinator", company: "Northwind", bullets: [{ id: "b1", text: "Ran releases." }] },
  ],
  education: [],
  skills: [],
  projects: [],
  certifications: [],
  languages: [],
};

/** Signed in, with a readable version that can be edited. */
async function signedIn() {
  const data = await createUserWithData();
  await db.tailoredResume.update({
    where: { id: data.resume.id },
    data: { profileSnapshot: snapshot },
  });
  current.user = { id: data.user.id };
  return data;
}

const writer = () => ({ id: randomUUID(), seq: 1 });
const retitle = (title: string): Edits => ({ ...NO_EDITS, fields: { e1: { title } } });
const stored = async (id: string) =>
  db.tailoredResume.findUniqueOrThrow({ where: { id } });

describe("saveEditsAction", () => {
  test("saves the edits and leaves the base profile and the snapshot alone", async () => {
    const { user, resume } = await signedIn();
    const profile = await db.profile.findUniqueOrThrow({ where: { userId: user.id } });

    const outcome = await saveEditsAction(resume.id, retitle("Lead"), null, writer(), user.id);

    expect(outcome.status).toBe("saved");
    const row = await stored(resume.id);
    expect(row.edits).toEqual(retitle("Lead"));
    expect(row.profileSnapshot).toEqual(snapshot);
    expect(await db.profile.findUniqueOrThrow({ where: { userId: user.id } })).toEqual(profile);
    expect(revalidatePath).toHaveBeenCalled();
  });

  test("does not overwrite newer work", async () => {
    const { user, resume } = await signedIn();
    await saveEditsAction(resume.id, retitle("Newer"), null, writer(), user.id);

    const outcome = await saveEditsAction(resume.id, retitle("Older"), null, writer(), user.id);

    expect(outcome.status).toBe("conflict");
    expect((await stored(resume.id)).edits).toEqual(retitle("Newer"));
  });

  test("saves on from its own version, and after a lost reply", async () => {
    const { user, resume } = await signedIn();
    const id = randomUUID();
    const first = await saveEditsAction(resume.id, retitle("One"), null, { id, seq: 1 }, user.id);
    const version = first.status === "saved" ? first.updatedAt : null;

    const second = await saveEditsAction(resume.id, retitle("Two"), version, { id, seq: 2 }, user.id);
    // The reply to the second never arrived, so the version sent is the old one.
    const third = await saveEditsAction(resume.id, retitle("Three"), version, { id, seq: 3 }, user.id);

    expect([second.status, third.status]).toEqual(["saved", "saved"]);
    expect((await stored(resume.id)).edits).toEqual(retitle("Three"));
  });

  test("refuses another user's version", async () => {
    const owner = await signedIn();
    const other = await signedIn();

    const outcome = await saveEditsAction(owner.resume.id, retitle("Mine"), null, writer(), other.user.id);

    expect(outcome.status).toBe("conflict");
    expect((await stored(owner.resume.id)).edits).toBeNull();
  });

  test.each([
    ["nobody is signed in", null],
    ["the screen is another account's", { id: "someone-else" }],
  ])("saves nothing when %s", async (_, signedInAs) => {
    const { user, resume } = await signedIn();
    current.user = signedInAs;

    const outcome = await saveEditsAction(resume.id, retitle("Lead"), null, writer(), user.id);

    expect(outcome.status).toBe("signed-out");
    expect((await stored(resume.id)).edits).toBeNull();
  });

  const many = Array.from({ length: 101 }, (_, n) => ({ id: `n${n}`, name: "x" }));
  const long = Array.from({ length: 50 }, (_, n) => ({ id: `n${n}`, text: "x".repeat(5000) }));

  test.each([
    ["edits of the wrong shape", { fields: {} }],
    ["a field over the limit", retitle("x".repeat(201))],
    ["more entries than a profile holds", { ...NO_EDITS, added: { skills: many } }],
    ["an added id the profile already has", { ...NO_EDITS, added: { skills: [{ id: "e1", name: "x" }] } }],
    ["an added job with no title", { ...NO_EDITS, added: { experience: [{ id: "n1" }] } }],
    ["more text than a resume holds", { ...NO_EDITS, added: { "bullets:e1": long } }],
  ])("refuses %s", async (_, edits) => {
    const { user, resume } = await signedIn();

    const outcome = await saveEditsAction(resume.id, edits, null, writer(), user.id);

    expect(outcome.status).toBe("invalid");
    expect((await stored(resume.id)).edits).toBeNull();
  });

  test("refuses what would not fit once a left-out entry is brought back", async () => {
    const { user, resume, job } = await signedIn();
    await db.change.create({
      data: {
        tailoredResumeId: resume.id,
        position: 1,
        kind: "ORDER_BULLETS",
        targetId: "e1",
        before: "Ran releases.",
        after: "",
        reason: "Not asked for",
        sourceIds: [],
        decision: "ACCEPTED",
      },
    });
    expect(job).toBeDefined();
    // With b1 left out there is room for 100; brought back, it is one too many.
    const full = Array.from({ length: 100 }, (_, n) => ({ id: `n${n}`, text: "x" }));

    const outcome = await saveEditsAction(
      resume.id,
      { ...NO_EDITS, added: { "bullets:e1": full } },
      null,
      writer(),
      user.id,
    );

    expect(outcome.status).toBe("invalid");
  });

  test("saves nothing for someone who is over the limit", async () => {
    const { user, resume } = await signedIn();
    await db.rateLimit.create({
      data: { id: user.id, key: editsSaveKey(user.id), count: 120, lastRequest: BigInt(Date.now()) },
    });

    const outcome = await saveEditsAction(resume.id, retitle("Lead"), null, writer(), user.id);

    expect(outcome).toMatchObject({ status: "failed", error: expect.stringContaining("Too many") });
  });
});
