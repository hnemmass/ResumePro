/**
 * What a Claude call costs. Prices checked 2026-12-13 at
 * https://platform.claude.com/docs/en/about-claude/pricing
 */

export const HAIKU = "claude-haiku-5-5";

export type Model = typeof HAIKU;

export type TokenUsage = {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
};

/** US dollars per million tokens. Cache writes are the 5-minute kind. */
type Rates = { input: number; output: number; cacheRead: number; cacheWrite: number };

/** A prompt longer than `longPromptAbove` is charged at `long`, all of it. */
type Price = { short: Rates; long: Rates; longPromptAbove: number };

const PRICES: Record<Model, Price> = {
  [HAIKU]: {
    short: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
    long: { input: 0.5, output: 2.5, cacheRead: 0.05, cacheWrite: 0.625 },
    longPromptAbove: 100_000,
  },
};

const MICRO_DOLLARS = 1_000_000;

export function costUsd(model: Model, usage: TokenUsage): number {
  const { short, long, longPromptAbove } = PRICES[model];
  const promptTokens =
    usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens;
  const rates = promptTokens > longPromptAbove ? long : short;
  // Dollars per million tokens is the same number as micro-dollars per token.
  const microDollars =
    usage.inputTokens * rates.input +
    usage.outputTokens * rates.output +
    usage.cacheReadTokens * rates.cacheRead +
    usage.cacheWriteTokens * rates.cacheWrite;

  return Math.round(microDollars) / MICRO_DOLLARS;
}
