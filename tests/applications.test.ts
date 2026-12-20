import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { setStatusAction } from "@/app/applications/actions";
import { db } from "@/lib/db/client";
import { listJobs } from "@/lib/db/jobs";
import { createUserWithData } from "./factories";

const current = vi.hoisted(() => ({
  user: null as { id: string; email: string } | null,
}));
const { revalidatePath } = vi.hoisted(() => ({ revalidatePath: vi.fn() }));

vi.mock("@/lib/auth/require-user", () => ({
  getCurrentUser: async () => current.user,
}));
vi.mock("next/cache", () => ({ revalidatePath }));

async function signedIn() {
  const data = await createUserWithData();
  current.user = data.user;
  return data;
}

const statusOf = async (jobId: string) =>
  (await db.job.findUniqueOrThrow({ where: { id: jobId } })).status;

beforeEach(() => {
  current.user = null;
  revalidatePath.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the applications list", () => {
  test("starts a job as a draft with nothing downloaded", async () => {
    const { user, job } = await signedIn();

    const listed = await listJobs(user.id);

    expect(listed).toEqual([
      expect.objectContaining({ id: job.id, status: "DRAFT", downloaded: false }),
    ]);
  });

  test("counts the changes left to review on the newest version", async () => {
    const { user, job, resume } = await signedIn();
    expect((await listJobs(user.id))[0].left).toBe(1);

    await db.change.updateMany({ where: { tailoredResumeId: resume.id }, data: { decision: "ACCEPTED" } });
    expect((await listJobs(user.id))[0].left).toBe(0);

    // A newer version starts over, with its own choices.
    await db.tailoredResume.create({
      data: {
        jobId: job.id,
        profileSnapshot: {},
        result: {},
        model: "test-model",
        createdAt: new Date(Date.now() + 1_000),
        changes: {
          create: [0, 1].map((position) => ({
            position,
            kind: "REWRITE" as const,
            targetId: `b${position}`,
            before: "Before",
            after: "After",
            reason: "Why",
            sourceIds: [],
          })),
        },
      },
    });
    expect((await listJobs(user.id))[0].left).toBe(2);
  });

  test("has nothing left to review for a job never tailored", async () => {
    const { user, job } = await signedIn();
    await db.tailoredResume.deleteMany({ where: { jobId: job.id } });

    expect((await listJobs(user.id))[0].left).toBeNull();
  });

  test("says downloaded when any version of the job was", async () => {
    const { user, job, resume } = await signedIn();
    await db.tailoredResume.update({
      where: { id: resume.id },
      data: { exportedAt: new Date() },
    });
    // A newer version that was never downloaded does not undo it.
    await db.tailoredResume.create({
      data: { jobId: job.id, profileSnapshot: {}, result: {}, model: "test-model" },
    });

    const [listed] = await listJobs(user.id);

    expect(listed.downloaded).toBe(true);
  });
});

describe("changing a status", () => {
  test("saves it and refreshes the list", async () => {
    const { user, job } = await signedIn();

    const outcome = await setStatusAction(job.id, "INTERVIEW", user.id);

    expect(outcome).toEqual({ status: "saved" });
    expect(await statusOf(job.id)).toBe("INTERVIEW");
    expect(revalidatePath).toHaveBeenCalledWith("/applications");
  });

  test("refuses another person's job", async () => {
    const { job } = await signedIn();
    const other = await signedIn();

    const outcome = await setStatusAction(job.id, "OFFER", other.user.id);

    expect(outcome.status).toBe("failed");
    expect(await statusOf(job.id)).toBe("DRAFT");
  });

  test.each([
    ["an unknown status", "HIRED"],
    ["no status", undefined],
  ])("refuses %s", async (_, status) => {
    const { user, job } = await signedIn();

    const outcome = await setStatusAction(job.id, status, user.id);

    expect(outcome.status).toBe("failed");
    expect(await statusOf(job.id)).toBe("DRAFT");
  });

  test("refuses an id that is not text", async () => {
    const { user } = await signedIn();

    const outcome = await setStatusAction({ not: "an id" }, "OFFER", user.id);

    expect(outcome.status).toBe("failed");
  });

  test("refuses someone signed out", async () => {
    const { user, job } = await signedIn();
    current.user = null;

    const outcome = await setStatusAction(job.id, "OFFER", user.id);

    expect(outcome).toEqual({
      status: "failed",
      error: expect.stringContaining("signed out"),
    });
    expect(await statusOf(job.id)).toBe("DRAFT");
  });

  test("refuses a screen left over from another account", async () => {
    const { job } = await signedIn();

    const outcome = await setStatusAction(job.id, "OFFER", randomUUID());

    expect(outcome).toEqual({
      status: "failed",
      error: expect.stringContaining("different account"),
    });
    expect(await statusOf(job.id)).toBe("DRAFT");
  });

  test("stops a flood of changes", async () => {
    const { user, job } = await signedIn();
    for (let sent = 0; sent < 60; sent += 1) {
      await setStatusAction(job.id, "APPLIED", user.id);
    }

    const outcome = await setStatusAction(job.id, "OFFER", user.id);

    expect(outcome).toEqual({
      status: "failed",
      error: expect.stringContaining("Too many"),
    });
    expect(await statusOf(job.id)).toBe("APPLIED");
  });

  test("answers plainly when the database fails", async () => {
    const { user, job } = await signedIn();
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    vi.spyOn(db.job, "updateMany").mockRejectedValueOnce(new Error("secret detail"));

    const outcome = await setStatusAction(job.id, "OFFER", user.id);

    expect(outcome).toEqual({
      status: "failed",
      error: "We couldn't save the status. Try again.",
    });
  });
});
