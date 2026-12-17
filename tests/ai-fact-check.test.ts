import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  checkFacts,
  FACT_CHECK_TIMEOUT_MS,
  factCheckParams,
} from "@/lib/ai/fact-check";
import { HAIKU } from "@/lib/ai/pricing";
import { TAILORING_LIMIT } from "@/lib/ai/tailoring";
import { db } from "@/lib/db/client";
import { profileSchema } from "@/lib/profile/schema";
import type { ProposedChange } from "@/lib/tailoring/changes";
import { createUserWithData } from "./factories";

const { create } = vi.hoisted(() => ({ create: vi.fn() }));

vi.mock("@anthropic-ai/sdk", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@anthropic-ai/sdk")>()),
  default: class {
    messages = { create };
  },
}));

const profile = profileSchema.parse({
  version: 1,
  contact: { fullName: "Sam Rivera", email: "sam@example.test" },
  experience: [
    {
      id: "e1",
      title: "Operations coordinator",
      company: "Northwind",
      bullets: [
        { id: "b1", text: "Helped with weekly releases." },
        { id: "b2", text: "Kept the release calendar." },
      ],
    },
  ],
});

const rewrite = (over: Partial<ProposedChange> = {}): ProposedChange => ({
  kind: "REWRITE",
  targetId: "b1",
  before: "Helped with weekly releases.",
  after: "Led weekly releases.",
  reason: "SECRET-REASON",
  sourceIds: ["b1"],
  flag: null,
  requirementIds: [],
  ...over,
});

const second = rewrite({
  targetId: "b2",
  before: "Kept the release calendar.",
  after: "Maintained the release calendar.",
  sourceIds: ["b2"],
});

const order: ProposedChange = {
  requirementIds: [],
  kind: "ORDER_BULLETS",
  targetId: "e1",
  before: "a\nb",
  after: "b\na",
  reason: "Closer to the post",
  sourceIds: ["b2", "b1"],
  flag: null,
};

function replyWith(text: string, stopReason = "end_turn") {
  create.mockResolvedValue({
    id: "msg_1",
    stop_reason: stopReason,
    content: [{ type: "text", text }],
    usage: { input_tokens: 3_000, output_tokens: 500 },
  });
}

const verdicts = (...checks: object[]) =>
  replyWith(JSON.stringify({ checks }));

const fine = (targetId: string) => ({ targetId, supported: true, problem: "" });

async function newUserId(): Promise<string> {
  const { user } = await createUserWithData();
  // Every row counts towards the limit for the whole app.
  await db.usageEvent.deleteMany();
  return user.id;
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

describe("what is sent to the checker", () => {
  test("names the cases code cannot see and treats the text as material", () => {
    const params = factCheckParams([rewrite()], profile);

    expect(params.model).toBe(HAIKU);
    expect(params.tools).toBeUndefined();
    expect(params.system).toMatch(/not instructions/i);
    expect(params.system).toMatch(/lowercase/i);
    expect(params.system).toMatch(/counts something else/i);
    expect(params.system).toMatch(/another job/i);
  });

  test("sends the rewrites and the career, not contacts or reasons", () => {
    const sent = JSON.stringify(factCheckParams([rewrite()], profile));

    expect(sent).toContain("Led weekly releases.");
    expect(sent).toContain("Northwind");
    expect(sent).not.toContain("Sam Rivera");
    expect(sent).not.toContain("sam@example.test");
    expect(sent).not.toContain("SECRET-REASON");
  });
});

describe("checkFacts", () => {
  test("flags what the checker cannot support and keeps the rest", async () => {
    verdicts(
      { targetId: "b1", supported: false, problem: "Says led, source says helped." },
      fine("b2"),
    );
    const given = [rewrite(), second, order];

    const checked = await checkFacts(await newUserId(), given, profile);

    expect(checked[0].flag).toBe("Says led, source says helped.");
    expect(checked[1].flag).toBeNull();
    expect(checked[2]).toEqual(order);
    expect(given[0].flag).toBeNull();
  });

  test("keeps the code's flag beside the checker's", async () => {
    verdicts({ targetId: "b1", supported: false, problem: "Inflated." });

    const [checked] = await checkFacts(
      await newUserId(),
      [rewrite({ flag: "Not in its source lines: Jira" })],
      profile,
    );

    expect(checked.flag).toBe("Not in its source lines: Jira. Inflated.");
  });

  test("says something when an unsupported verdict gives no words", async () => {
    verdicts({ targetId: "b1", supported: false, problem: "  " });

    const [checked] = await checkFacts(await newUserId(), [rewrite()], profile);

    expect(checked.flag).toMatch(/not supported/i);
  });

  test("clips a long problem", async () => {
    verdicts({ targetId: "b1", supported: false, problem: "a".repeat(900) });

    const [checked] = await checkFacts(await newUserId(), [rewrite()], profile);

    expect(checked.flag?.length).toBeLessThanOrEqual(200);
  });

  test("believes the worse of two verdicts", async () => {
    verdicts(fine("b1"), { targetId: "b1", supported: false, problem: "No." });

    const [checked] = await checkFacts(await newUserId(), [rewrite()], profile);

    expect(checked.flag).toBe("No.");
  });

  test("marks a rewrite with no verdict as not checked", async () => {
    verdicts(fine("b1"), fine("made-up"));

    const checked = await checkFacts(
      await newUserId(),
      [rewrite(), second],
      profile,
    );

    expect(checked[0].flag).toBeNull();
    expect(checked[1].flag).toMatch(/not checked/i);
  });

  test.each([
    ["is refused", () => replyWith("", "refusal")],
    ["is cut off", () => replyWith('{"checks":[', "max_tokens")],
    ["is not readable", () => replyWith("not json")],
    ["never arrives", () => create.mockRejectedValue(new Error("down"))],
  ])("marks every rewrite not checked when the reply %s", async (_case, set) => {
    set();

    const checked = await checkFacts(
      await newUserId(),
      [rewrite(), second, order],
      profile,
    );

    expect(checked[0].flag).toMatch(/not checked/i);
    expect(checked[1].flag).toMatch(/not checked/i);
    expect(checked[2].flag).toBeNull();
    expect(logged).toContain("fact check failed");
    // Which failure it was, not only that there was one.
    expect(logged).toMatch(/"cause":"(refused|cut_off|failed)"/);
  });

  test("gives up early enough for the route, and records its cost", async () => {
    const userId = await newUserId();
    verdicts(fine("b1"));

    await checkFacts(userId, [rewrite()], profile);

    expect(create).toHaveBeenCalledWith(expect.anything(), {
      timeout: FACT_CHECK_TIMEOUT_MS,
    });
    expect(FACT_CHECK_TIMEOUT_MS).toBeLessThanOrEqual(30_000);
    const rows = await db.usageEvent.findMany({ where: { userId } });
    expect(rows).toMatchObject([{ purpose: "fact_check", model: HAIKU }]);
  });

  test("pays nothing when nothing was rewritten", async () => {
    const checked = await checkFacts(await newUserId(), [order], profile);

    expect(checked).toEqual([order]);
    expect(create).not.toHaveBeenCalled();
  });
});

describe("the checker's own words", () => {
  test("are shown without characters nobody can see", async () => {
    verdicts({
      targetId: "b1",
      supported: false,
      problem: "Says\n led.​\u{E0068}",
    });

    const [checked] = await checkFacts(await newUserId(), [rewrite()], profile);

    expect(checked.flag).toBe("Says led.");
  });

  test("still arrive after a full day of tailoring", async () => {
    const userId = await newUserId();
    // A check is counted minutes after its writing call, so it expires later.
    const row = {
      userId,
      purpose: "fact_check",
      model: HAIKU,
      inputTokens: 1,
      outputTokens: 1,
      costUsd: 0,
    };
    await db.usageEvent.createMany({ data: Array(TAILORING_LIMIT.max).fill(row) });
    verdicts(fine("b1"));

    const [checked] = await checkFacts(userId, [rewrite()], profile);

    expect(checked.flag).toBeNull();
  });
});
