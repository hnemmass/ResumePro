import { afterAll, beforeEach, describe, expect, test, vi } from "vitest";
import { extractText, getDocumentProxy } from "unpdf";
import { GET } from "@/app/api/resumes/[id]/pdf/route";
import { deleteUser } from "@/lib/db/account";
import { db } from "@/lib/db/client";
import { saveProfile } from "@/lib/db/profile";
import { pdfRunKey, releaseLimit, withinLimit } from "@/lib/db/rate-limit";
import * as resumes from "@/lib/db/resumes";
import { profileSchema } from "@/lib/profile/schema";
import { NO_EDITS } from "@/lib/tailoring/edits";
import { createUserWithData } from "./factories";

type User = { id: string };

const current = vi.hoisted(() => ({ user: null as User | null }));

// Session reading is covered by auth.test.ts; here only who is signed in matters.
vi.mock("@/lib/auth/require-user", () => ({
  getCurrentUser: async () => current.user,
}));

const snapshot = profileSchema.parse({
  version: 1,
  contact: { fullName: "Old Name", email: "old@example.test" },
  experience: [
    {
      id: "e1",
      title: "Operations coordinator",
      company: "Northwind",
      bullets: [
        { id: "b1", text: "Ran weekly releases." },
        { id: "b2", text: "Kept the calendar." },
        { id: "b3", text: "Filed reports." },
      ],
    },
  ],
  skills: [
    { id: "k1", name: "Ticketing" },
    { id: "k2", name: "Juggling" },
  ],
});

type Decision = "PENDING" | "ACCEPTED" | "REJECTED";

const rewrite = (
  targetId: string,
  after: string,
  decision: Decision,
  position: number,
) => ({
  position,
  kind: "REWRITE" as const,
  targetId,
  before: "Before",
  after,
  reason: "Because",
  sourceIds: [targetId],
  decision,
});

const skillOrder = (ids: string[], position: number) => ({
  ...rewrite("skills", "Ticketing", "ACCEPTED", position),
  kind: "ORDER_SKILLS" as const,
  sourceIds: ids,
});

const userIds: string[] = [];

type Version = {
  profile?: object;
  edits?: object;
  changes?: (ReturnType<typeof rewrite> | ReturnType<typeof skillOrder>)[];
};

/** A signed-in user with one tailored version. Returns its id. */
async function version({ profile = snapshot, edits, changes = [] }: Version = {}) {
  const { user, resume } = await createUserWithData();
  userIds.push(user.id);
  current.user = { id: user.id };
  await db.change.deleteMany({ where: { tailoredResumeId: resume.id } });
  await db.tailoredResume.update({
    where: { id: resume.id },
    data: {
      profileSnapshot: profile,
      ...(edits && { edits }),
      changes: { create: changes },
    },
  });
  await db.profile.delete({ where: { userId: user.id } });
  const contact = { fullName: "Sam Rivera", email: "sam@example.test" };
  await saveProfile(user.id, profileSchema.parse({ version: 1, contact }), null);
  return resume.id;
}

const download = (id: string) =>
  GET(new Request(`http://localhost:3000/api/resumes/${id}/pdf`), {
    params: Promise.resolve({ id }),
  });

async function read(response: Response) {
  expect(response.status).toBe(200);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const { text, totalPages } = await extractText(bytes, { mergePages: true });
  // Where a line breaks is layout, not content.
  return { text: text.replace(/\s+/g, " "), totalPages };
}

async function expectRefused(response: Response, status: number, says: RegExp) {
  expect(response.status).toBe(status);
  await expect(response.json()).resolves.toMatchObject({
    success: false,
    data: null,
    error: expect.stringMatching(says),
  });
}

/** What the code under test printed. */
let logged: string;

beforeEach(() => {
  current.user = null;
  logged = "";
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    logged += String(chunk);
    return true;
  });
});

afterAll(async () => {
  for (const id of userIds) await deleteUser(id);
  await db.$disconnect();
});

describe("what the PDF holds", () => {
  test("accepted changes are in, pending and rejected ones are not", async () => {
    const id = await version({
      changes: [
        rewrite("b1", "Coordinated weekly releases.", "ACCEPTED", 0),
        rewrite("b2", "Owned the roadmap.", "PENDING", 1),
        rewrite("b3", "Audited everything.", "REJECTED", 2),
        skillOrder(["k1"], 3),
      ],
    });

    const { text } = await read(await download(id));

    expect(text).toContain("Coordinated weekly releases.");
    expect(text).toContain("Kept the calendar.");
    expect(text).toContain("Filed reports.");
    expect(text).toContain("Ticketing");
    expect(text).not.toMatch(/Ran weekly|roadmap|Audited|Juggling/);
  });

  test("the person's edits are in, and contact details are the current ones", async () => {
    const id = await version({
      edits: { ...NO_EDITS, fields: { b2: { text: "Ran the calendar for 9 teams." } } },
    });

    const { text } = await read(await download(id));

    expect(text).toContain("Ran the calendar for 9 teams.");
    expect(text).toContain("Sam Rivera");
    expect(text).toContain("sam@example.test");
    expect(text).not.toMatch(/Kept the calendar|Old Name/);
  });

  test("long and accented text runs over pages with nothing lost", async () => {
    const bullets = Array.from({ length: 90 }, (_, n) => ({
      id: `n${n}`,
      text: `Point ${n}: coordinated the office files and profiles for every team in turn.`,
    }));
    const word = "Z".repeat(300);
    const id = await version({
      profile: profileSchema.parse({
        version: 1,
        contact: { fullName: "", email: "" },
        summary: { id: "s1", text: `Łukasz Dvořák, Nguyễn Thị, café — €5 “quoted” ${word}` },
        experience: [{ id: "e1", title: "Planner", company: "Contoso", bullets }],
      }),
    });

    const { text, totalPages } = await read(await download(id));

    expect(totalPages).toBeGreaterThan(1);
    expect(text).toContain("Łukasz Dvořák, Nguyễn Thị, café — €5 “quoted”");
    for (const { text: bullet } of bullets) expect(text).toContain(bullet);
    // Broken over lines rather than cut off at the edge.
    expect(text.match(/Z/g)?.length).toBe(word.length);
  });

  test("characters that only look different are printed plainly", async () => {
    const id = await version({
      edits: {
        ...NO_EDITS,
        fields: {
          // A Word bullet, an emoji selector and a manual line break among them.
          b1: { text: "Led e\u2011commerce\twork\u200b and\vmore.\ufe0f \uf0b7 Daily." },
        },
      },
    });

    const { text } = await read(await download(id));

    expect(text).toContain("Led e-commerce work and more. • Daily.");
  });
});

describe("how the page is laid out", () => {
  test("the name has room, clear of the contact details under it", async () => {
    const response = await download(await version());
    const pdf = await getDocumentProxy(new Uint8Array(await response.arrayBuffer()));
    const { items } = await (await pdf.getPage(1)).getTextContent();
    // How far up the page a line's baseline is, in points.
    const baseline = (words: string) => {
      const item = items.find((item) => "str" in item && item.str.includes(words));
      return (item as { transform: number[] }).transform[5];
    };

    // At least the small line's own height, at its size and spacing.
    expect(baseline("Sam Rivera") - baseline("sam@example.test")).toBeGreaterThan(18);
  });
});

const exportedAt = async (id: string) =>
  (await db.tailoredResume.findUniqueOrThrow({ where: { id } })).exportedAt;

describe("the record of a download", () => {
  test("is made when the PDF is built", async () => {
    const id = await version();
    const before = Date.now();

    await download(id);

    expect((await exportedAt(id))?.getTime()).toBeGreaterThanOrEqual(before);
  });

  test("that cannot be written costs no PDF, and says why in the log", async () => {
    const id = await version();
    const fail = vi.spyOn(resumes, "markExported").mockRejectedValueOnce(new TypeError("down"));

    expect((await download(id)).status).toBe(200);

    expect(logged).toContain("pdf.export_not_recorded");
    expect(logged).toContain(`"versionId":"${id}"`);
    expect(logged).toContain('"errorName":"TypeError"');
    fail.mockRestore();
  });

  test("is not made when it is refused, or for someone else", async () => {
    const theirs = await version({ profile: {} });
    await download(theirs);
    await version();
    await download(theirs);

    expect(await exportedAt(theirs)).toBeNull();
  });
});

describe("the response", () => {
  test("is a download named after the person, never cached", async () => {
    const response = await download(await version());

    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="Sam-Rivera-resume.pdf"',
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});

describe("refusals", () => {
  test("someone signed out is told so", async () => {
    const id = await version();
    current.user = null;

    await expectRefused(await download(id), 401, /signed out/);
  });

  test("another person's resume is not found", async () => {
    const theirs = await version();
    await version();

    await expectRefused(await download(theirs), 404, /no longer exists/);
  });

  test("an id that is not one is not found", async () => {
    await version();

    await expectRefused(await download("y".repeat(200)), 404, /no longer exists/);
  });

  test("text the font cannot draw is named, not printed as junk", async () => {
    const id = await version({
      edits: { ...NO_EDITS, fields: { b1: { text: "Secretwork Ж 中" } } },
    });

    await expectRefused(await download(id), 422, /Ж 中/);
    expect(logged).not.toContain("Secretwork");
  });

  test("an empty resume is refused", async () => {
    const id = await version({
      profile: profileSchema.parse({ version: 1, contact: { fullName: "", email: "" } }),
    });
    await db.profile.delete({ where: { userId: current.user!.id } });

    await expectRefused(await download(id), 422, /nothing to print/);
  });

  test("a version whose saved profile cannot be read is refused", async () => {
    const id = await version({ profile: {} });

    await expectRefused(await download(id), 422, /Tailor again/);
  });

  test("unreadable edits fail rather than being left out", async () => {
    const id = await version({ edits: { contact: "broken" } });

    await expectRefused(await download(id), 500, /couldn't build/);
    expect(logged).toContain("pdf.failed");
  });

  test("a character that cannot be seen is named by its number", async () => {
    const id = await version({
      edits: { ...NO_EDITS, fields: { b1: { text: "Odd \ue000 mark" } } },
    });

    await expectRefused(await download(id), 422, /U\+E000/);
  });

  test("far more text than a resume holds is not built", async () => {
    const id = await version({
      edits: {
        ...NO_EDITS,
        summary: { id: "s9", text: `a${"\n".repeat(900)}a` },
      },
    });

    await expectRefused(await download(id), 422, /too long/);
  });

  test("one PDF at a time is built for each person", async () => {
    const id = await version();
    const key = pdfRunKey(current.user!.id);
    await withinLimit(key, 1, 60_000);

    await expectRefused(await download(id), 409, /already being built/);

    await releaseLimit(key);
    expect((await download(id)).status).toBe(200);
    // And each build gives its hold back.
    expect((await download(id)).status).toBe(200);
  });

  test("too many downloads in a minute are stopped", async () => {
    const id = await version();
    for (let n = 0; n < 10; n += 1) expect((await download(id)).status).toBe(200);

    await expectRefused(await download(id), 429, /Wait a minute/);
  });
});
