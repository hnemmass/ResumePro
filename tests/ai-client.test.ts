import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { callClaude, type ClaudeCall } from "@/lib/ai/client";
import { HAIKU } from "@/lib/ai/pricing";
import { db } from "@/lib/db/client";
import { createUserWithData } from "./factories";

const { create, construct } = vi.hoisted(() => ({
  create: vi.fn(),
  construct: vi.fn(),
}));

vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = { create };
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
