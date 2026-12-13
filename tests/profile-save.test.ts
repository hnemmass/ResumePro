import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, test, vi } from "vitest";
import { saveProfileAction } from "@/app/profile/actions";
import { db } from "@/lib/db/client";
import * as profileDb from "@/lib/db/profile";
import { withinLimit } from "@/lib/db/rate-limit";
import { emptyProfile } from "@/lib/profile/empty";

const current = vi.hoisted(() => ({ user: null as { id: string } | null }));

// Session reading is covered by auth.test.ts; here only who is signed in matters.
vi.mock("@/lib/auth/require-user", () => ({
  getCurrentUser: async () => current.user,
}));

const { getProfile, saveProfile } = profileDb;

const sample = (fullName: string) => ({
  ...emptyProfile(),
  contact: { fullName, email: "sam@example.test", links: [] },
});

function newUser() {
  const id = randomUUID();
  return db.user.create({
    data: { id, name: "Sam", email: `${id}@example.test` },
  });
}

/** Saves a first profile and returns the token the next save must send. */
async function seed(userId: string, fullName = "Sam Rivera") {
  const result = await saveProfile(userId, sample(fullName), null);
  if (result.status !== "saved") throw new Error("seed failed");
  return result.updatedAt;
}

/** Calls the action as the signed-in user's own editor would. */
function send(
  data: unknown,
  version: unknown,
  { writer = { id: randomUUID(), seq: 1 } as unknown, ownerId = current.user?.id } = {},
) {
  return saveProfileAction(data, version, writer, ownerId);
}

const storedName = async (userId: string) =>
  (await getProfile(userId))?.data.contact.fullName;

beforeEach(() => {
  current.user = null;
  vi.restoreAllMocks();
});

afterAll(async () => {
  await db.user.deleteMany();
  await db.$disconnect();
});

describe("loading and saving a profile", () => {
  test("a new user has none", async () => {
    const user = await newUser();

    expect(await getProfile(user.id)).toBeNull();
  });

  test("knows whether a user has saved one, without reading it", async () => {
    const [user, other] = [await newUser(), await newUser()];
    await seed(other.id);

    expect(await profileDb.hasProfile(user.id)).toBe(false);
    expect(await profileDb.hasProfile(other.id)).toBe(true);
    await expect(profileDb.hasProfile("")).rejects.toThrow("userId");
  });

  test("the first save creates it", async () => {
    const user = await newUser();

    const updatedAt = await seed(user.id);

    expect(await getProfile(user.id)).toEqual({
      data: sample("Sam Rivera"),
      updatedAt,
    });
  });

  test("a save from the latest version replaces it and moves the version on", async () => {
    const user = await newUser();
    const first = await seed(user.id);

    const result = await saveProfile(user.id, sample("Sam R."), first);

    expect(result.status).toBe("saved");
    expect(await storedName(user.id)).toBe("Sam R.");
    expect((await getProfile(user.id))?.updatedAt.getTime()).toBeGreaterThan(
      first.getTime(),
    );
  });

  test("a save from an older version is refused", async () => {
    const user = await newUser();
    const first = await seed(user.id);
    await saveProfile(user.id, sample("Newer"), first);

    const result = await saveProfile(user.id, sample("Older tab"), first);

    expect(result).toEqual({ status: "conflict" });
    expect(await storedName(user.id)).toBe("Newer");
  });

  test("a first save is refused when a profile already exists", async () => {
    const user = await newUser();
    await seed(user.id);

    const result = await saveProfile(user.id, sample("Second tab"), null);

    expect(result).toEqual({ status: "conflict" });
    expect(await storedName(user.id)).toBe("Sam Rivera");
  });

  test("an empty user id saves nothing", async () => {
    await expect(saveProfile("", sample("x"), null)).rejects.toThrow(/userId/);
  });

  test("a first save for a deleted account is an error, not a conflict", async () => {
    await expect(saveProfile(randomUUID(), sample("x"), null)).rejects.toThrow();
  });

  test("stored data that cannot be read is an error, never a blank profile", async () => {
    const user = await newUser();
    await db.profile.create({ data: { userId: user.id, data: { version: 9 } } });

    await expect(getProfile(user.id)).rejects.toThrow();
  });
});

describe("a save whose reply was lost", () => {
  const editor = randomUUID();
  const attempt = (seq: number) => ({ id: editor, seq });

  test.each([
    ["the first save", false],
    ["a later save", true],
  ])("does not block the same editor after %s", async (_name, seeded) => {
    const user = await newUser();
    const version = seeded ? await seed(user.id) : null;
    await saveProfile(user.id, sample("Written"), version, attempt(1));

    const retry = await saveProfile(user.id, sample("Typed since"), version, attempt(2));

    expect(retry.status).toBe("saved");
    expect(await storedName(user.id)).toBe("Typed since");
  });

  test("still refuses another editor", async () => {
    const user = await newUser();
    const version = await seed(user.id);
    await saveProfile(user.id, sample("Mine"), version, attempt(1));

    const other = { id: randomUUID(), seq: 5 };
    const result = await saveProfile(user.id, sample("Theirs"), version, other);

    expect(result).toEqual({ status: "conflict" });
    expect(await storedName(user.id)).toBe("Mine");
  });

  test("never lets an older attempt that arrives late undo a newer one", async () => {
    const user = await newUser();
    const version = await seed(user.id);
    await saveProfile(user.id, sample("Newer"), version, attempt(2));

    const late = await saveProfile(user.id, sample("Older"), version, attempt(1));

    expect(late).toEqual({ status: "conflict" });
    expect(await storedName(user.id)).toBe("Newer");
  });
});

describe("the save limit", () => {
  test("allows so many in a window, then starts over", async () => {
    const key = randomUUID();
    const hit = (now: number) => withinLimit(key, 2, 1000, now);

    expect([await hit(0), await hit(10), await hit(20)]).toEqual([true, true, false]);
    expect(await hit(1000)).toBe(true);
  });
});

describe("the save action", () => {
  test("says so when signed out, without leaving the screen", async () => {
    const user = await newUser();

    const result = await send(sample("x"), null, { ownerId: user.id });

    expect(result).toMatchObject({ status: "signed-out" });
    expect(await getProfile(user.id)).toBeNull();
  });

  test("never writes one account's editor into another account", async () => {
    const owner = await newUser();
    current.user = await newUser();

    const result = await send(sample("Owner's details"), null, { ownerId: owner.id });

    expect(result).toMatchObject({ status: "signed-out" });
    expect(await getProfile(current.user.id)).toBeNull();
    expect(await getProfile(owner.id)).toBeNull();
  });

  test.each([undefined, { id: "x", seq: 1 }, { id: randomUUID(), seq: 0 }])(
    "refuses %j as the writer",
    async (writer) => {
      current.user = await newUser();

      const result = await saveProfileAction(sample("x"), null, writer, current.user.id);

      expect(result.status).toBe("invalid");
    },
  );

  test("stops saving for a while after far more saves than typing makes", async () => {
    current.user = await newUser();
    const key = `profile-save:${current.user.id}`;
    await db.rateLimit.create({
      data: { id: randomUUID(), key, count: 120, lastRequest: BigInt(Date.now()) },
    });

    const result = await send(sample("x"), null);

    expect(result).toMatchObject({ status: "failed" });
    expect(await getProfile(current.user.id)).toBeNull();
  });

  test("saves for the signed-in user and returns the next version", async () => {
    const user = await newUser();
    current.user = user;

    const first = await send(sample("Sam Rivera"), null);
    if (first.status !== "saved") throw new Error(first.status);
    const second = await send(sample("Sam R."), first.updatedAt);

    expect(second.status).toBe("saved");
    expect(await storedName(user.id)).toBe("Sam R.");
  });

  test("cannot touch another user's profile", async () => {
    const owner = await newUser();
    const version = await seed(owner.id, "Owner");
    const other = await newUser();
    current.user = other;

    const result = await send(sample("Intruder"), version.toISOString());

    expect(result.status).toBe("conflict");
    expect(await storedName(owner.id)).toBe("Owner");
    expect(await getProfile(other.id)).toBeNull();
  });

  test.each([undefined, null, "text", { version: 1 }])(
    "stores nothing for invalid data %j",
    async (data) => {
      current.user = await newUser();

      const result = await send(data, null);

      expect(result.status).toBe("invalid");
      expect(await getProfile(current.user.id)).toBeNull();
    },
  );

  test.each([undefined, "yesterday", 5])(
    "refuses %j as the version",
    async (version) => {
      current.user = await newUser();

      const result = await send(sample("x"), version);

      expect(result.status).toBe("invalid");
    },
  );

  test("refuses a profile far longer than any resume", async () => {
    current.user = await newUser();
    const bullets = Array.from({ length: 50 }, (_, i) => ({
      id: `b${i}`,
      text: "a".repeat(5000),
    }));
    const experience = [{ id: "e1", title: "t", company: "c", bullets }];

    const result = await send({ ...sample("x"), experience }, null);

    expect(result).toEqual({
      status: "invalid",
      error: "Your profile is too long to save. Shorten some entries.",
    });
    expect(await getProfile(current.user.id)).toBeNull();
  });

  test("says so when saving fails, and logs no resume text", async () => {
    current.user = await newUser();
    vi.spyOn(profileDb, "saveProfile").mockRejectedValue(
      new Error("Invalid query: { fullName: 'Sam Rivera' }"),
    );
    const written = vi.spyOn(process.stdout, "write").mockReturnValue(true);

    const result = await send(sample("Sam Rivera"), null);

    expect(result).toEqual({
      status: "failed",
      error: "We couldn't save your profile. Try again.",
    });
    const output = written.mock.calls.join();
    expect(output).toContain("profile save failed");
    expect(output).toContain(current.user.id);
    expect(output).not.toContain("Sam Rivera");
  });
});
