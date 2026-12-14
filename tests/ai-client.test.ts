import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { callClaude, type ClaudeCall } from "@/lib/ai/client";
import { HAIKU, OPUS, SONNET } from "@/lib/ai/pricing";
import { db } from "@/lib/db/client";
import { createUserWithData } from "./factories";

const { create, stream, construct } = vi.hoisted(() => ({
  create: vi.fn(),
  stream: vi.fn(),
  construct: vi.fn(),
}));

vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = { create };
    beta = { messages: { stream } };
    constructor(options: unknown) {
      construct(options);
    }
  },
}));

const reply = (stopReason: string, usage: object = {}) => ({
  id: "msg_1",
  stop_reason: stopReason,
  content: [{ type: "text", text: "ok" }],
  usage: {
    input_tokens: 8_000,
    output_tokens: 2_000,
    cache_read_input_tokens: null,
    cache_creation_input_tokens: null,
    ...usage,
  },
});

async function newCall(): Promise<ClaudeCall> {
  const { user } = await createUserWithData();
  // Every row counts towards the limit for the whole app.
  await db.usageEvent.deleteMany();
  return {
    userId: user.id,
    purpose: "import",
    limit: { max: 1, appMax: 100, windowMs: 60_000 },
    params: {
      model: HAIKU,
      max_tokens: 1_000,
      messages: [{ role: "user", content: "My resume: Sam Rivera" }],
    },
  };
}

const rowsOf = (userId: string) =>
  db.usageEvent.findMany({ where: { userId } });

/** What the code under test printed. */
let logged: string;

beforeEach(() => {
  logged = "";
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    logged += String(chunk);
    return true;
  });
  create.mockReset();
  stream.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

afterAll(async () => {
  await db.user.deleteMany();
  await db.$disconnect();
});

describe("a call to Claude", () => {
  test("returns the reply and records what it cost", async () => {
    const call = await newCall();
    create.mockResolvedValue(reply("end_turn"));

    const message = await callClaude(call);

    expect(message.id).toBe("msg_1");
    expect(create).toHaveBeenCalledWith(call.params);
    const [row] = await rowsOf(call.userId);
    expect(row).toMatchObject({
      purpose: "import",
      model: HAIKU,
      inputTokens: 8_000,
      outputTokens: 2_000,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
    });
    expect(row.costUsd.toNumber()).toBe(0.0018);
  });

  // A retry would be a second paid request with no row of its own, and the
  // SDK's own debug log prints the request body, resume and all.
  test("gives up in time, never retries and keeps the SDK quiet", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "made-up-key");
    create.mockResolvedValue(reply("end_turn"));

    await callClaude(await newCall());

    expect(construct).toHaveBeenCalledWith({
      apiKey: "made-up-key",
      timeout: 60_000,
      maxRetries: 0,
      logLevel: "off",
    });
  });

  test.each([
    ["refusal", "refused"],
    ["max_tokens", "cut_off"],
    ["model_context_window_exceeded", "cut_off"],
  ])("treats a %s reply as an error and still records it", async (stop, reason) => {
    const call = await newCall();
    create.mockResolvedValue(reply(stop));

    await expect(callClaude(call)).rejects.toMatchObject({ reason });

    const [row] = await rowsOf(call.userId);
    expect(row.costUsd.toNumber()).toBe(0.0018);
  });

  test("keeps the row when the request fails, and logs no resume text", async () => {
    const call = await newCall();
    create.mockRejectedValue(
      Object.assign(new Error("bad request near Sam Rivera"), { status: 400 }),
    );

    await expect(callClaude(call)).rejects.toMatchObject({ reason: "failed" });

    expect(await rowsOf(call.userId)).toHaveLength(1);
    expect(logged).toContain(call.userId);
    expect(logged).toContain("400");
    expect(logged).not.toContain("Sam Rivera");
  });

  test("sends nothing once the limit is reached", async () => {
    const call = await newCall();
    create.mockResolvedValue(reply("end_turn"));
    await callClaude(call);
    create.mockClear();

    await expect(callClaude(call)).rejects.toMatchObject({ reason: "limit" });
    expect(create).not.toHaveBeenCalled();
  });

  test("sends nothing once the whole app is at its limit", async () => {
    const call = await newCall();

    await expect(
      callClaude({ ...call, limit: { ...call.limit, appMax: 0 } }),
    ).rejects.toMatchObject({ reason: "busy" });
    expect(create).not.toHaveBeenCalled();
  });

  test("without a key, sends nothing and uses up no attempt", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    const call = await newCall();

    await expect(callClaude(call)).rejects.toMatchObject({
      reason: "not_configured",
    });

    expect(create).not.toHaveBeenCalled();
    expect(await rowsOf(call.userId)).toHaveLength(0);
  });

  test("still returns a paid reply when recording it fails, and logs the cost", async () => {
    const call = await newCall();
    create.mockImplementation(async () => {
      await db.usageEvent.deleteMany({ where: { userId: call.userId } });
      return reply("end_turn");
    });

    await expect(callClaude(call)).resolves.toMatchObject({ id: "msg_1" });

    expect(logged).toContain('"costUsd":0.0018');
    expect(logged).toContain('"input":8000');
    expect(logged).toContain('"cacheRead":0');
    expect(logged).toContain('"cacheWrite":0');
  });
});

/** One attempt as `usage.iterations` reports it. */
const attempt = (type: string, model: string, input: number, output: number) => ({
  type,
  model,
  input_tokens: input,
  output_tokens: output,
  cache_read_input_tokens: 0,
  cache_creation_input_tokens: 0,
});

const handOver = (category: string | null) => ({
  type: "fallback",
  from: { model: OPUS },
  to: { model: "claude-opus-4-8" },
  trigger: { type: "refusal", category },
});

/** A reply Opus 4.8 gave after Opus 5.5 declined. */
const fellBack = (category: string | null, declinedOutput = 0) => ({
  ...reply("end_turn", {
    input_tokens: 1_000,
    output_tokens: 100,
    iterations: [
      attempt("message", OPUS, 1_000, declinedOutput),
      attempt("fallback_message", "claude-opus-4-8", 1_000, 100),
    ],
  }),
  model: "claude-opus-4-8",
  content: [handOver(category), { type: "text", text: "ok" }],
});

const answers = (message: object) =>
  stream.mockReturnValue({ on: vi.fn(), finalMessage: async () => message });

async function writingCall(model: ClaudeCall["params"]["model"] = OPUS) {
  const call = await newCall();
  return {
    ...call,
    purpose: "tailoring" as const,
    params: { ...call.params, model },
  };
}

const rowsByPurpose = async (userId: string) =>
  Object.fromEntries(
    (await rowsOf(userId)).map((row) => [
      row.purpose,
      { model: row.model, output: row.outputTokens, cost: row.costUsd.toNumber() },
    ]),
  );

describe("a call to a writing model", () => {
  test.each([
    [OPUS, "claude-opus-4-8"],
    [SONNET, "claude-sonnet-5"],
  ] as const)("streams %s with its fallback named", async (model, fallback) => {
    const call = await writingCall(model);
    answers({ ...reply("end_turn"), model });

    await expect(callClaude(call)).resolves.toMatchObject({ id: "msg_1" });

    expect(create).not.toHaveBeenCalled();
    expect(stream).toHaveBeenCalledWith(
      {
        ...call.params,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: [{ model: fallback }],
      },
      { signal: expect.any(AbortSignal) },
    );
  });

  test("records a reply the requested model gave", async () => {
    const call = await writingCall();
    answers({ ...reply("end_turn"), model: OPUS });

    await callClaude(call);

    expect(await rowsByPurpose(call.userId)).toEqual({
      tailoring: { model: OPUS, output: 2_000, cost: 0.072 },
    });
  });

  test("costs each attempt at its own model's rates", async () => {
    const call = await writingCall();
    answers(fellBack("cyber", 200));

    await callClaude(call);

    expect(await rowsByPurpose(call.userId)).toEqual({
      "tailoring:declined": { model: OPUS, output: 200, cost: 0.008 },
      tailoring: { model: "claude-opus-4-8", output: 100, cost: 0.0075 },
    });
  });

  test.each([
    ["cyber", 0],
    [null, 0],
    ["bio", 0.004],
    ["frontier_llm", 0.004],
    ["reasoning_extraction", 0.004],
  ])(
    "bills a %s refusal before any output as the API does",
    async (category, cost) => {
      const call = await writingCall();
      answers(fellBack(category));

      await callClaude(call);

      const rows = await rowsByPurpose(call.userId);
      expect(rows["tailoring:declined"].cost).toBe(cost);
    },
  );

  test("charges a declined attempt whose category it cannot tell", async () => {
    const call = await writingCall();
    answers({ ...fellBack("cyber"), content: [{ type: "text", text: "ok" }] });

    await callClaude(call);

    const rows = await rowsByPurpose(call.userId);
    expect(rows["tailoring:declined"].cost).toBe(0.004);
  });

  test("records both attempts when every model declines", async () => {
    const call = await writingCall();
    answers({
      ...fellBack("cyber"),
      stop_reason: "refusal",
      stop_details: { type: "refusal", category: "cyber" },
      usage: {
        input_tokens: 1_000,
        output_tokens: 0,
        iterations: [
          attempt("message", OPUS, 1_000, 0),
          attempt("fallback_message", "claude-opus-4-8", 1_000, 0),
        ],
      },
    });

    await expect(callClaude(call)).rejects.toMatchObject({ reason: "refused" });

    expect(await rowsByPurpose(call.userId)).toEqual({
      "tailoring:declined": { model: OPUS, output: 0, cost: 0 },
      tailoring: { model: "claude-opus-4-8", output: 0, cost: 0 },
    });
  });

  test("a declined attempt does not count against the daily limit", async () => {
    const call = await writingCall();
    call.limit = { ...call.limit, max: 2 };
    answers(fellBack("cyber"));

    await callClaude(call);

    await expect(callClaude(call)).resolves.toBeDefined();
  });

  test("keeps the row when the stream fails, and logs no resume text", async () => {
    const call = await writingCall();
    stream.mockReturnValue({
      on: vi.fn(),
      finalMessage: async () => {
        throw new Error("stream broke near Sam Rivera");
      },
    });

    await expect(callClaude(call)).rejects.toMatchObject({ reason: "failed" });

    expect(await rowsOf(call.userId)).toHaveLength(1);
    expect(logged).not.toContain("Sam Rivera");
  });
});

describe("a writing call that breaks off", () => {
  test("records the input the API had already counted", async () => {
    const call = await writingCall();
    let listen: (event: object) => void = () => {};
    stream.mockReturnValue({
      on: (_event: string, listener: typeof listen) => {
        listen = listener;
      },
      finalMessage: async () => {
        const { usage } = reply("", { input_tokens: 1_000, output_tokens: 1 });
        listen({ type: "message_start", message: { model: OPUS, usage } });
        throw new Error("aborted");
      },
    });

    await expect(callClaude(call)).rejects.toMatchObject({ reason: "failed" });

    expect(await rowsByPurpose(call.userId)).toEqual({
      tailoring: { model: OPUS, output: 1, cost: 0.00402 },
    });
  });
});

describe("an account deleted during a call", () => {
  test("keeps the cost of every attempt", async () => {
    const call = await writingCall();
    await db.usageEvent.deleteMany();
    stream.mockReturnValue({
      on: vi.fn(),
      finalMessage: async () => {
        await db.user.delete({ where: { id: call.userId } });
        return fellBack("bio");
      },
    });

    await callClaude(call);

    const rows = await db.usageEvent.findMany({ orderBy: { purpose: "asc" } });
    expect(rows.map((row) => [row.purpose, row.userId, row.costUsd.toNumber()]))
      .toEqual([
        ["tailoring", null, 0.0075],
        ["tailoring:declined", null, 0.004],
      ]);
  });
});
