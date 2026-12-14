import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { readFileSync } from "node:fs";
import { maxDuration, POST } from "@/app/api/profile/import/route";
import { COUNT_TIMEOUT_MS, REQUEST_TIMEOUT_MS } from "@/lib/ai/client";
import { db } from "@/lib/db/client";
import * as rateLimit from "@/lib/db/rate-limit";
import { createUserWithData } from "./factories";

const current = vi.hoisted(() => ({ user: null as { id: string } | null }));
const { create, countTokens, after } = vi.hoisted(() => ({
  create: vi.fn(),
  countTokens: vi.fn(),
  after: vi.fn(),
}));

// Only works inside a running Next.js server.
vi.mock("next/server", () => ({ after }));

// Session reading is covered by auth.test.ts; here only who is signed in matters.
vi.mock("@/lib/auth/require-user", () => ({
  getCurrentUser: async () => current.user,
}));

vi.mock("@anthropic-ai/sdk", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@anthropic-ai/sdk")>()),
  default: class {
    messages = { create, countTokens };
  },
}));

const ORIGIN = "http://localhost:3000";
const FOUR_MB = 4 * 1024 * 1024;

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

const extracted = {
  ...nothing,
  contact: { ...nothing.contact, fullName: "Sam Rivera" },
  notImported: ["Awards: none"],
};

function replyWith(reply: object, stopReason = "end_turn") {
  create.mockResolvedValue({
    id: "msg_1",
    stop_reason: stopReason,
    content: [{ type: "text", text: JSON.stringify(reply) }],
    usage: { input_tokens: 3_000, output_tokens: 900 },
  });
}

/** A PDF by its first bytes, padded to `size`. */
function pdf(size = 100): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(size);
  bytes.set(new TextEncoder().encode("%PDF-1.7"));
  return bytes;
}

function upload(
  body: BodyInit | null = pdf(),
  headers: Record<string, string> = { origin: ORIGIN },
) {
  return POST(requestOf(body, headers));
}

function requestOf(
  body: BodyInit | null,
  headers: Record<string, string> = { origin: ORIGIN },
  signal?: AbortSignal,
) {
  return new Request(`${ORIGIN}/api/profile/import`, {
    method: "POST",
    headers: {
      "content-type": "application/pdf",
      "x-profile-owner": current.user?.id ?? "",
      ...headers,
    },
    body,
    signal,
    // Node needs this for a body that is a stream.
    duplex: "half",
  } as RequestInit);
}

async function signIn(): Promise<string> {
  const { user } = await createUserWithData();
  // Every row counts towards the limit for the whole app.
  await db.usageEvent.deleteMany();
  current.user = { id: user.id };
  return user.id;
}

const rowsOf = (userId: string) =>
  db.usageEvent.findMany({ where: { userId } });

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
  create.mockReset();
  countTokens.mockReset();
  after.mockReset();
  countTokens.mockResolvedValue({ input_tokens: 3_000 });
  replyWith(extracted);
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await db.user.deleteMany();
  await db.$disconnect();
});

describe("uploading a resume", () => {
  test("returns a draft profile and what was not imported", async () => {
    await signIn();

    const response = await upload();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      error: null,
      data: {
        profile: { contact: { fullName: "Sam Rivera" } },
        notImported: ["Awards: none"],
      },
    });
  });

  test("does not save the draft", async () => {
    const userId = await signIn();
    const before = await db.profile.findUnique({ where: { userId } });

    await upload();

    const after = await db.profile.findUnique({ where: { userId } });
    expect(after).toEqual(before);
  });

  test("accepts a file of exactly 4 MB", async () => {
    await signIn();

    const response = await upload(pdf(FOUR_MB));

    expect(response.status).toBe(200);
  });

  test("is given longer than the two calls to Claude can take", () => {
    const slowest = COUNT_TIMEOUT_MS + REQUEST_TIMEOUT_MS;
    expect(maxDuration * 1000).toBeGreaterThan(slowest);
  });

  test("accepts a file of exactly 60,000 tokens", async () => {
    await signIn();
    countTokens.mockResolvedValue({ input_tokens: 60_000 });

    expect((await upload()).status).toBe(200);
  });

  test("counts the tokens of the same request it then sends", async () => {
    await signIn();

    await upload();

    const [counted] = countTokens.mock.calls[0];
    const [sent] = create.mock.calls[0];
    const { max_tokens: limit, ...rest } = sent;
    expect(limit).toBeGreaterThan(0);
    expect(counted).toEqual(rest);
  });
});

describe("an upload that is refused before Claude is called", () => {
  afterEach(() => {
    expect(countTokens).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  test("from someone signed out", async () => {
    await expectRefused(await upload(), 401, /signed out/i);
  });

  test.each([
    ["another site", { origin: "https://evil.example" }],
    ["no origin at all", {}],
  ])("from %s", async (_name, headers: Record<string, string>) => {
    await signIn();

    await expectRefused(await upload(pdf(), headers), 403, /try again/i);
  });

  test("of a file that is not a PDF, whatever it is called", async () => {
    await signIn();

    const response = await upload(new TextEncoder().encode("PK\u0003\u0004 docx"));

    await expectRefused(response, 415, /PDF/);
  });

  test.each([
    ["an empty file", new Uint8Array(0)],
    ["no body", null],
  ])("of %s", async (_name, body) => {
    await signIn();

    await expectRefused(await upload(body), 415, /PDF/);
  });

  test("of a file over 4 MB", async () => {
    await signIn();

    await expectRefused(await upload(pdf(FOUR_MB + 1)), 413, /4 MB/);
  });

  test("that says it is over 4 MB, without reading it", async () => {
    await signIn();

    const request = requestOf(pdf(), {
      origin: ORIGIN,
      "content-length": String(FOUR_MB + 1),
    });

    await expectRefused(await POST(request), 413, /4 MB/);
    expect(request.bodyUsed).toBe(false);
  });

  test("that streams past 4 MB without saying its size", async () => {
    await signIn();
    let sent = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1;
        controller.enqueue(pdf(1024 * 1024));
      },
    });

    await expectRefused(await upload(endless), 413, /4 MB/);
    expect(sent).toBeLessThan(10);
  });

  test("that breaks off part way", async () => {
    await signIn();
    const broken = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.error(new Error("connection lost"));
      },
    });

    await expectRefused(await upload(broken), 500, /try again/i);
  });

  test("after too many tries in a minute", async () => {
    await signIn();
    const limit = vi.spyOn(rateLimit, "withinLimit").mockResolvedValue(false);

    await expectRefused(await upload(), 429, /wait a minute/i);
    expect(limit).toHaveBeenCalledWith(
      `profile-import:${current.user?.id}`,
      10,
      60_000,
    );
  });
});

describe("an upload the user cancels", () => {
  test("is not paid for when cancelled while being counted", async () => {
    const userId = await signIn();
    const cancel = new AbortController();
    countTokens.mockImplementation(async () => {
      cancel.abort();
      return { input_tokens: 3_000 };
    });

    await POST(requestOf(pdf(), { origin: ORIGIN }, cancel.signal));

    expect(create).not.toHaveBeenCalled();
    await expect(rowsOf(userId)).resolves.toEqual([]);
    expect(logged).not.toContain("resume import failed");
  });

  test("passes the cancel on to the token count", async () => {
    await signIn();
    const request = requestOf(pdf());

    await POST(request);

    expect(countTokens.mock.calls[0][1]).toMatchObject({ signal: request.signal });
  });

  test("keeps a paid call running until its cost is recorded", async () => {
    const userId = await signIn();

    await upload();

    expect(after).toHaveBeenCalledTimes(1);
    await after.mock.calls[0][0];
    const [row] = await rowsOf(userId);
    expect(row.inputTokens).toBe(3_000);
  });

  test("is allowed to reach the function on Vercel", () => {
    const config = JSON.parse(readFileSync("vercel.json", "utf8"));

    expect(config.functions["app/api/profile/import/route.ts"]).toEqual({
      supportsCancellation: true,
    });
  });
});

describe("an upload that Claude cannot take", () => {
  test("is not paid for when the file is very long", async () => {
    const userId = await signIn();
    countTokens.mockResolvedValue({ input_tokens: 60_001 });

    await expectRefused(await upload(), 422, /too long/i);
    expect(create).not.toHaveBeenCalled();
    await expect(rowsOf(userId)).resolves.toEqual([]);
  });

  test.each([
    [400, 422, /couldn't open/i],
    [413, 422, /couldn't open/i],
    [529, 502, /try again/i],
  ])(
    "answers %i from the token count with %i",
    async (apiStatus, status, says) => {
      const userId = await signIn();
      countTokens.mockRejectedValue(
        Object.assign(new Error("Sam Rivera resume"), { status: apiStatus }),
      );

      await expectRefused(await upload(), status, says);
      expect(create).not.toHaveBeenCalled();
      await expect(rowsOf(userId)).resolves.toEqual([]);
      expect(logged).not.toContain("Sam Rivera");
    },
  );

  test("is refused the sixth time in a day", async () => {
    const userId = await signIn();
    await db.usageEvent.createMany({
      data: Array.from({ length: 5 }, () => ({
        userId,
        purpose: "import",
        model: "test-model",
        inputTokens: 1,
        outputTokens: 1,
        costUsd: 0,
      })),
    });

    await expectRefused(await upload(), 429, /24 hours/);
    expect(create).not.toHaveBeenCalled();
    // Nor is the file sent to be counted.
    expect(countTokens).not.toHaveBeenCalled();
  });

  test("is refused once everyone together has had a hundred", async () => {
    const userId = await signIn();
    const { user: others } = await createUserWithData();
    await db.usageEvent.createMany({
      data: Array.from({ length: 100 }, () => ({
        userId: others.id,
        purpose: "import",
        model: "test-model",
        inputTokens: 1,
        outputTokens: 1,
        costUsd: 0,
      })),
    });

    await expectRefused(await upload(), 429, /limit for everyone/);
    expect(countTokens).not.toHaveBeenCalled();
    await expect(rowsOf(userId)).resolves.toEqual([]);
  });

  test.each([
    ["refusal", 422, /couldn't read/i],
    ["max_tokens", 422, /too long/i],
  ])("says so when the reply stops with %s", async (stop, status, says) => {
    await signIn();
    replyWith(extracted, stop);

    await expectRefused(await upload(), status, says);
  });

  test("says so when the request to the model fails", async () => {
    await signIn();
    create.mockRejectedValue(
      Object.assign(new Error("Sam Rivera resume"), {
        status: 529,
        type: "overloaded_error",
        requestID: "req_made_up",
      }),
    );

    await expectRefused(await upload(), 502, /try again/i);
    expect(logged).toContain("overloaded_error");
    expect(logged).toContain("req_made_up");
    expect(logged).not.toContain("Sam Rivera");
  });

  test("says so when nothing could be read", async () => {
    await signIn();
    replyWith(nothing);

    await expectRefused(await upload(), 502, /try again/i);
  });

  test("says so when no key is set up", async () => {
    await signIn();
    vi.stubEnv("ANTHROPIC_API_KEY", "");

    await expectRefused(await upload(), 503, /isn't available/i);
    vi.unstubAllEnvs();
  });

  test("hides the cause of a database error", async () => {
    const userId = await signIn();
    vi.spyOn(db, "$transaction").mockRejectedValue(
      new Error("insert failed for Sam Rivera"),
    );

    await expectRefused(await upload(), 500, /^We couldn't import/);
    expect(logged).toContain(userId);
    expect(logged).not.toContain("Sam Rivera");
  });
});

describe("an upload from another account's screen", () => {
  test("is refused before anything is read or charged", async () => {
    // Arrange
    const { user } = await createUserWithData();
    current.user = user;

    // Act
    const response = await upload(pdf(), {
      origin: ORIGIN,
      "x-profile-owner": "someone-else",
    });

    // Assert
    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({
      error: expect.stringContaining("different account"),
    });
    expect(countTokens).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });
});
