import { afterAll, describe, expect, test } from "vitest";
import { deleteUser } from "@/lib/db/account";
import { db } from "@/lib/db/client";
import { getJob, listJobs } from "@/lib/db/jobs";
import { getProfile } from "@/lib/db/profile";
import { getTailoredResume } from "@/lib/db/resumes";
import { createUserWithData } from "./factories";

afterAll(async () => {
  await db.user.deleteMany();
  await db.$disconnect();
});

describe("ownership", () => {
  test("a user reads their own data", async () => {
    const { user, job, resume } = await createUserWithData();

    expect(await getProfile(user.id)).not.toBeNull();
    expect(await listJobs(user.id)).toHaveLength(1);
    expect((await getJob(user.id, job.id))?.id).toBe(job.id);
    expect((await getTailoredResume(user.id, resume.id))?.changes).toHaveLength(1);
  });

  test("a user cannot read another user's job or resume by id", async () => {
    const owner = await createUserWithData();
    const other = await createUserWithData();

    expect(await getJob(other.user.id, owner.job.id)).toBeNull();
    expect(await getTailoredResume(other.user.id, owner.resume.id)).toBeNull();
    expect((await listJobs(other.user.id)).map((job) => job.id)).toEqual([
      other.job.id,
    ]);
  });

  test("an empty user id matches nothing", async () => {
    await createUserWithData();

    await expect(listJobs("")).rejects.toThrow(/userId/);
    await expect(getProfile("")).rejects.toThrow(/userId/);
  });
});

describe("sign-in accounts", () => {
  test("one provider account cannot be linked twice", async () => {
    const { user } = await createUserWithData();
    const link = {
      userId: user.id,
      providerId: "google",
      accountId: user.id,
    };

    // The factory already linked this pair.
    await expect(
      db.account.create({ data: { id: `dup-${user.id}`, ...link } }),
    ).rejects.toMatchObject({ code: "P2002" });
  });
});

describe("account deletion", () => {
  test("removes every row the user owns and no one else's", async () => {
    await db.user.deleteMany();
    await db.usageEvent.deleteMany();
    const gone = await createUserWithData();
    await createUserWithData();

    await deleteUser(gone.user.id);

    const counts = await Promise.all([
      db.user.count(),
      db.session.count(),
      db.account.count(),
      db.profile.count(),
      db.job.count(),
      db.tailoredResume.count(),
      db.change.count(),
      db.usageEvent.count(),
    ]);
    // Usage rows stay, with no user, so that limits and costs survive.
    expect(counts).toEqual([1, 1, 1, 1, 1, 1, 1, 2]);
    expect(await db.usageEvent.count({ where: { userId: null } })).toBe(1);
  });

  test.each(["profile-save", "profile-import", "job-analysis"])(
    "removes the %s counter, which has no foreign key",
    async (name) => {
      const { user } = await createUserWithData();
      const key = `${name}:${user.id}`;
      await db.rateLimit.create({
        data: { id: key, key, count: 1, lastRequest: BigInt(0) },
      });

      await deleteUser(user.id);

      expect(await db.rateLimit.findUnique({ where: { key } })).toBeNull();
    },
  );

  test("every foreign key but usage cascades, so new tables are not left behind", async () => {
    const rules = await db.$queryRaw<{ name: string; delete_rule: string }[]>`
      SELECT constraint_name AS name, delete_rule
      FROM information_schema.referential_constraints`;

    expect(rules.length).toBeGreaterThan(0);
    expect(rules.filter((rule) => rule.delete_rule !== "CASCADE")).toEqual([
      { name: "usage_event_userId_fkey", delete_rule: "SET NULL" },
    ]);
  });
});
