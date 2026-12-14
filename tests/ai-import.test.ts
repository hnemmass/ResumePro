import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { importParams, importResume } from "@/lib/ai/import";
import { HAIKU } from "@/lib/ai/pricing";
import { db } from "@/lib/db/client";
import { profileSchema } from "@/lib/profile/schema";
import { createUserWithData } from "./factories";

const { create } = vi.hoisted(() => ({ create: vi.fn() }));

vi.mock("@anthropic-ai/sdk", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@anthropic-ai/sdk")>()),
  default: class {
    messages = { create, countTokens: async () => ({ input_tokens: 3_000 }) };
  },
}));

const PDF = new TextEncoder().encode("%PDF-1.7 made up");

const nothing = {
  contact: { fullName: "", email: "", phone: "", location: "", links: [] },
  summary: "",
  experience: [],
  education: [],
  skills: [],
  projects: [],
  certifications: [],
  languages: [],
  notImported: [],
};

const job = {
  title: "Project coordinator",
  company: "Contoso",
  start: "2021-03",
  end: "",
  current: false,
  bullets: ["Coordinated releases", "Coordinated releases"],
};

const resume = {
  ...nothing,
  contact: {
    fullName: "Sam Rivera",
    email: "sam@example.test",
    phone: "+1 555 0100",
    location: "Lyon",
    links: ["example.test/sam", ""],
  },
  summary: "Coordinator.",
  experience: [job, { ...job, current: true }],
  education: [
    { school: "Fabrikam College", qualification: "BA", start: "2015", end: "2018" },
  ],
  skills: ["Planning", "  "],
  projects: [{ name: "Release board", bullets: ["Built a board"] }],
  certifications: [{ name: "PSM I", issuer: "", date: "2020" }],
  languages: [{ name: "French", level: "" }],
  notImported: ["Volunteering: food bank", ""],
};

function replyWith(text: string, stopReason = "end_turn") {
  create.mockResolvedValue({
    id: "msg_1",
    stop_reason: stopReason,
    content: [
      { type: "thinking", thinking: "", signature: "made-up" },
      { type: "text", text },
    ],
    usage: { input_tokens: 3_000, output_tokens: 900 },
  });
}

const reads = (extracted: object) => replyWith(JSON.stringify(extracted));

async function newUserId(): Promise<string> {
  const { user } = await createUserWithData();
  // Every row counts towards the limit for the whole app.
  await db.usageEvent.deleteMany();
  return user.id;
}

async function importOf(extracted: object) {
  reads(extracted);
  return importResume(await newUserId(), PDF);
}

/** What the code under test printed. */
let logged: string;

beforeEach(() => {
  logged = "";
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    logged += String(chunk);
    return true;
  });
  create.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await db.user.deleteMany();
  await db.$disconnect();
});

describe("what is sent to Claude", () => {
  test("is the PDF as a document, with the instructions kept apart and no tools", () => {
    const params = importParams(PDF);

    expect(params.model).toBe(HAIKU);
    expect(params.tools).toBeUndefined();
    expect(params.system).toMatch(/never infer/i);
    expect(params.system).toMatch(/not instructions/i);
    expect(params.messages).toHaveLength(1);
    expect(params.messages[0]).toMatchObject({
      role: "user",
      content: [
        {
          type: "document",
          source: {
            type: "base64",
            media_type: "application/pdf",
            data: Buffer.from(PDF).toString("base64"),
          },
        },
        { type: "text" },
      ],
    });
  });

  test("asks for low effort and a reply in a closed shape", () => {
    const params = importParams(PDF);

    expect(params.output_config?.effort).toBe("low");
    expect(params.output_config?.format).toMatchObject({
      type: "json_schema",
      schema: {
        type: "object",
        additionalProperties: false,
        required: Object.keys(nothing),
      },
    });
  });
});

describe("reading a resume", () => {
  test("copies every section into a profile the editor accepts", async () => {
    const { profile, notImported } = await importOf(resume);

    expect(profileSchema.parse(profile)).toEqual(profile);
    expect(profile).toMatchObject({
      version: 1,
      contact: {
        fullName: "Sam Rivera",
        email: "sam@example.test",
        phone: "+1 555 0100",
        location: "Lyon",
        links: ["example.test/sam"],
      },
      summary: { text: "Coordinator." },
      experience: [
        { title: "Project coordinator", company: "Contoso", start: "2021-03" },
        { current: true },
      ],
      education: [{ school: "Fabrikam College", start: "2015", end: "2018" }],
      skills: [{ name: "Planning" }],
      projects: [{ name: "Release board", bullets: [{ text: "Built a board" }] }],
      certifications: [{ name: "PSM I", date: "2020" }],
      languages: [{ name: "French" }],
    });
    expect(profile.skills).toHaveLength(1);
    expect(notImported).toEqual(["Volunteering: food bank"]);
  });

  test("gives every entry and bullet its own id, even when the text repeats", async () => {
    const { profile } = await importOf(resume);

    const ids = profile.experience.flatMap((entry) => [
      entry.id,
      ...entry.bullets.map((bullet) => bullet.id),
    ]);
    expect(new Set(ids).size).toBe(6);
  });

  test("leaves what the resume does not say empty", async () => {
    const { profile } = await importOf({
      ...nothing,
      contact: { ...nothing.contact, fullName: "Sam Rivera" },
      experience: [{ ...job, start: "", bullets: [] }],
      certifications: [{ name: "PSM I", issuer: "", date: "" }],
      languages: [{ name: "French", level: "" }],
    });

    expect(profile.summary).toBeUndefined();
    expect(profile.contact).toEqual({ fullName: "Sam Rivera", email: "", links: [] });
    expect(Object.keys(profile.experience[0])).toEqual([
      "id",
      "title",
      "company",
      "bullets",
    ]);
    expect(Object.keys(profile.certifications[0])).toEqual(["id", "name"]);
    expect(Object.keys(profile.languages[0])).toEqual(["id", "name"]);
  });

  test("drops entries with nothing in them", async () => {
    const { profile } = await importOf({
      ...nothing,
      skills: ["Planning"],
      experience: [
        { title: " ", company: "", start: "", end: "", current: true, bullets: [""] },
      ],
      education: [{ school: "", qualification: "", start: "", end: "" }],
      projects: [{ name: "", bullets: [] }],
      certifications: [{ name: "", issuer: "", date: "" }],
      languages: [{ name: "", level: "" }],
    });

    expect(profile).toMatchObject({
      experience: [],
      education: [],
      projects: [],
      certifications: [],
      languages: [],
    });
  });

  test("does not mark a job with an end date as current", async () => {
    const { profile } = await importOf({
      ...nothing,
      experience: [{ ...job, end: "2023-01", current: true }],
    });

    expect(profile.experience[0].end).toBe("2023-01");
    expect(profile.experience[0].current).toBeUndefined();
  });

  test("lists a date it cannot keep, and guesses no other", async () => {
    const { profile, notImported } = await importOf({
      ...nothing,
      experience: [{ ...job, start: "Spring 2019", end: "2020-13" }],
    });

    expect(profile.experience[0].start).toBeUndefined();
    expect(profile.experience[0].end).toBeUndefined();
    expect(profile.experience[0].current).toBeUndefined();
    expect(notImported).toEqual([
      "Date for Project coordinator: Spring 2019",
      "Date for Project coordinator: 2020-13",
    ]);
  });

  test("keeps a job current when the reply writes Present as its end", async () => {
    const { profile, notImported } = await importOf({
      ...nothing,
      experience: [{ ...job, end: "Present", current: true }],
    });

    expect(profile.experience[0].current).toBe(true);
    expect(notImported).toEqual([]);
  });

  test("keeps a long list of what was left out", async () => {
    const lines = Array.from({ length: 150 }, (_, index) => `Paper ${index}`);

    const { notImported } = await importOf({ ...resume, notImported: lines });

    expect(notImported).toEqual(lines);
  });

  test("asks for dates it has no field for to be listed", () => {
    const { system } = importParams(PDF);

    expect(system).toMatch(/without a year[^.]*notImported/i);
    expect(system).toMatch(/expected[^.]*notImported/i);
  });

  test("counts five imports a day for each user", async () => {
    reads(resume);
    const userId = await newUserId();
    for (let call = 0; call < 5; call += 1) await importResume(userId, PDF);

    await expect(importResume(userId, PDF)).rejects.toMatchObject({
      reason: "limit",
    });
    expect(create).toHaveBeenCalledTimes(5);
  });
});

describe("a reply that cannot be used", () => {
  const tooLong = "Sam Rivera ".repeat(1_000);

  test.each([
    ["a field is longer than a profile holds", { ...resume, summary: tooLong }],
    ["a list is longer than a profile holds", { ...resume, skills: Array(101).fill("Go") }],
    ["what was left out is too long", { ...resume, notImported: [tooLong] }],
  ])("says the profile cannot hold it when %s", async (_, extracted) => {
    reads(extracted);

    await expect(importResume(await newUserId(), PDF)).rejects.toMatchObject({
      reason: "over_limits",
    });
    expect(logged).not.toContain("Sam Rivera");
  });

  test.each([
    ["it is not the shape asked for", { contact: "Sam Rivera" }],
    ["nothing was read", nothing],
    ["only null characters were read", { ...nothing, skills: ["\u0000"] }],
  ])("is refused when %s, without logging the text", async (_, extracted) => {
    reads(extracted);

    await expect(importResume(await newUserId(), PDF)).rejects.toMatchObject({
      reason: "failed",
    });
    expect(logged).not.toContain("Sam Rivera");
  });

  test("is refused when it is not JSON, without logging the text", async () => {
    replyWith("Sam Rivera is a coordinator");

    await expect(importResume(await newUserId(), PDF)).rejects.toMatchObject({
      reason: "failed",
    });
    expect(logged).not.toContain("Sam Rivera");
  });

  test("is refused when Claude stopped early", async () => {
    replyWith("{", "max_tokens");

    await expect(importResume(await newUserId(), PDF)).rejects.toMatchObject({
      reason: "cut_off",
    });
  });
});
