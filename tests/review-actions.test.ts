import { afterAll, beforeEach, describe, expect, test, vi } from "vitest";
import { acceptAllAction, decideChangeAction } from "@/app/jobs/[id]/review/actions";
import { db } from "@/lib/db/client";
import { reviewKey } from "@/lib/db/rate-limit";
import * as resumesDb from "@/lib/db/resumes";
import { createUserWithData } from "./factories";

const current = vi.hoisted(() => ({ user: null as { id: string } | null }));
const { revalidatePath } = vi.hoisted(() => ({ revalidatePath: vi.fn() }));

vi.mock("@/lib/auth/require-user", () => ({
  getCurrentUser: async () => current.user,
}));
vi.mock("next/cache", () => ({ revalidatePath }));

beforeEach(() => {
  revalidatePath.mockClear();
});

afterAll(async () => {
  await db.user.deleteMany();
  await db.$disconnect();
});

/** Signed in, with one version holding one pending change. */
async function signedIn() {
  const data = await createUserWithData();
  const [change] = await db.change.findMany({
    where: { tailoredResumeId: data.resume.id },
  });
  current.user = { id: data.user.id };
  return { ...data, change };
}

const decisionOf = async (id: string) =>
  (await db.change.findUniqueOrThrow({ where: { id } })).decision;

describe("decideChangeAction", () => {
  test("saves the decision of the signed-in owner", async () => {
    const { user, change } = await signedIn();

    const outcome = await decideChangeAction(change.id, "ACCEPTED", user.id);

    expect(outcome).toEqual({ status: "saved" });
    expect(await decisionOf(change.id)).toBe("ACCEPTED");
    expect(revalidatePath).toHaveBeenCalled();
  });

  test.each([
    ["nobody is signed in", null, "signed out"],
    ["the screen is another account's", { id: "someone-else" }, "different account"],
  ])("saves nothing when %s", async (_, signedInAs, message) => {
    const { user, change } = await signedIn();
    current.user = signedInAs;

    const outcome = await decideChangeAction(change.id, "ACCEPTED", user.id);

    expect(outcome).toMatchObject({ error: expect.stringContaining(message) });
    expect(await decisionOf(change.id)).toBe("PENDING");
  });

  test("refuses another user's change", async () => {
    const owner = await signedIn();
    const other = await signedIn();

    const outcome = await decideChangeAction(owner.change.id, "ACCEPTED", other.user.id);

    expect(outcome.status).toBe("failed");
    expect(await decisionOf(owner.change.id)).toBe("PENDING");
  });

  test.each([
    ["a made-up decision", "c1", "MAYBE"],
    ["an empty id", "", "ACCEPTED"],
    ["an id that is not text", { not: "c1" }, "ACCEPTED"],
  ])("refuses %s", async (_, changeId, decision) => {
    const { user, change } = await signedIn();

    const outcome = await decideChangeAction(changeId, decision, user.id);

    expect(outcome.status).toBe("failed");
    expect(await decisionOf(change.id)).toBe("PENDING");
  });

  test("answers, rather than throws, when the database fails", async () => {
    const { user, change } = await signedIn();
    const save = vi
      .spyOn(resumesDb, "setChangeDecision")
      .mockRejectedValueOnce(new Error("down"));

    const outcome = await decideChangeAction(change.id, "ACCEPTED", user.id);

    expect(outcome).toEqual({
      status: "failed",
      error: "We couldn't save that. Try again.",
    });
    save.mockRestore();
  });
});

describe("acceptAllAction", () => {
  test("accepts the listed changes and answers with what is saved", async () => {
    const { user, resume, change } = await signedIn();

    const outcome = await acceptAllAction(resume.id, [change.id], user.id);

    expect(outcome).toEqual({
      status: "saved",
      decisions: { [change.id]: "ACCEPTED" },
    });
    expect(await decisionOf(change.id)).toBe("ACCEPTED");
  });

  test("says so when a listed change was rejected elsewhere", async () => {
    const { user, resume, change } = await signedIn();
    await db.change.update({
      where: { id: change.id },
      data: { decision: "REJECTED" },
    });

    const outcome = await acceptAllAction(resume.id, [change.id], user.id);

    expect(outcome).toEqual({
      status: "saved",
      decisions: { [change.id]: "REJECTED" },
    });
  });

  test("fails for a version that no longer exists", async () => {
    const { user, change } = await signedIn();

    const outcome = await acceptAllAction("gone", [change.id], user.id);

    expect(outcome.status).toBe("failed");
  });

  test("changes nothing on another user's version", async () => {
    const owner = await signedIn();
    const other = await signedIn();

    const outcome = await acceptAllAction(owner.resume.id, [owner.change.id], other.user.id);

    expect(outcome.status).toBe("failed");
    expect(await decisionOf(owner.change.id)).toBe("PENDING");
  });

  test.each([
    ["an empty id", "", ["c1"]],
    ["no list of changes", "r1", "c1"],
    ["too many changes", "r1", Array.from({ length: 1001 }, (_, n) => `c${n}`)],
  ])("refuses %s", async (_, resumeId, changeIds) => {
    const { user } = await signedIn();

    const outcome = await acceptAllAction(resumeId, changeIds, user.id);

    expect(outcome.status).toBe("failed");
  });
});

test("saves nothing for someone who is over the limit", async () => {
  const { user, change } = await signedIn();
  await db.rateLimit.create({
    data: {
      id: user.id,
      key: reviewKey(user.id),
      count: 120,
      lastRequest: BigInt(Date.now()),
    },
  });

  const outcome = await decideChangeAction(change.id, "ACCEPTED", user.id);

  expect(outcome).toMatchObject({ error: expect.stringContaining("Too many") });
  expect(await decisionOf(change.id)).toBe("PENDING");
});
