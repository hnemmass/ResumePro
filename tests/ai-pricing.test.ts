import { describe, expect, test } from "vitest";
import {
  costUsd,
  FALLBACKS,
  HAIKU,
  OPUS,
  SONNET,
  type TokenUsage,
} from "@/lib/ai/pricing";

const usage = (counts: Partial<TokenUsage>): TokenUsage => ({
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  ...counts,
});

describe("cost of a Haiku 5.5 call", () => {
  test.each([
    ["input", { inputTokens: 100_000 }, 0.01],
    ["output", { outputTokens: 1_000_000 }, 0.5],
    ["cache read", { cacheReadTokens: 100_000 }, 0.001],
    ["cache write", { cacheWriteTokens: 100_000 }, 0.0125],
  ])("charges %s tokens at their own rate", (_, counts, expected) => {
    expect(costUsd(HAIKU, usage(counts))).toBe(expected);
  });

  test("adds the four kinds together", () => {
    const counts = usage({ inputTokens: 8_000, outputTokens: 2_000 });

    expect(costUsd(HAIKU, counts)).toBe(0.0018);
  });

  test("charges the higher rates for the whole of a prompt over 100,000", () => {
    const counts = usage({ inputTokens: 100_002, outputTokens: 1_000 });

    expect(costUsd(HAIKU, counts)).toBe(0.052501);
  });

  test("counts cached tokens towards the 100,000", () => {
    const counts = usage({ inputTokens: 1_000, cacheReadTokens: 100_000 });

    expect(costUsd(HAIKU, counts)).toBe(0.0055);
  });

  test("rounds to the six decimals the database keeps", () => {
    expect(costUsd(HAIKU, usage({ inputTokens: 7 }))).toBe(0.000001);
  });
});

const MILLION = 1_000_000;

describe("cost of a call to a writing model", () => {
  test.each([
    [OPUS, 4, 20, 0.2, 5],
    [SONNET, 2, 10, 0.1, 2.5],
    ["claude-opus-4-8", 5, 25, 0.5, 6.25],
    ["claude-sonnet-5", 2, 10, 0.2, 2.5],
  ] as const)(
    "charges %s at its own rates, however long the prompt",
    (model, input, output, cacheRead, cacheWrite) => {
      expect(costUsd(model, usage({ inputTokens: MILLION }))).toBe(input);
      expect(costUsd(model, usage({ outputTokens: MILLION }))).toBe(output);
      expect(costUsd(model, usage({ cacheReadTokens: MILLION }))).toBe(cacheRead);
      expect(costUsd(model, usage({ cacheWriteTokens: MILLION }))).toBe(cacheWrite);
    },
  );

  test("each falls back to the earlier model of its own family", () => {
    expect(FALLBACKS).toEqual({
      [OPUS]: "claude-opus-4-8",
      [SONNET]: "claude-sonnet-5",
    });
  });
});
