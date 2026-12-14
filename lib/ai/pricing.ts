/**
 * What a Claude call costs. Prices checked 2026-12-14 at
 * https://platform.claude.com/docs/en/about-claude/pricing
 */

export const HAIKU = "claude-haiku-5-5";
export const SONNET = "claude-sonnet-5-5";
export const OPUS = "claude-opus-5-5";
const EARLIER_SONNET = "claude-sonnet-5";
const EARLIER_OPUS = "claude-opus-4-8";

export type Model =
  | typeof HAIKU
  | typeof SONNET
  | typeof OPUS
  | typeof EARLIER_SONNET
  | typeof EARLIER_OPUS;

/** Who takes over when a safety filter declines a writing call. */
export const FALLBACKS: Partial<Record<Model, Model>> = {
  [OPUS]: EARLIER_OPUS,
  [SONNET]: EARLIER_SONNET,
};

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

/** One price however long the prompt is. */
const flat = (rates: Rates): Price => ({
  short: rates,
  long: rates,
  longPromptAbove: Number.POSITIVE_INFINITY,
});

const PRICES: Record<Model, Price> = {
  [HAIKU]: {
    short: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
    long: { input: 0.5, output: 2.5, cacheRead: 0.05, cacheWrite: 0.625 },
    longPromptAbove: 100_000,
  },
  [OPUS]: flat({ input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 }),
  [SONNET]: flat({ input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 }),
  [EARLIER_OPUS]: flat({ input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 }),
  [EARLIER_SONNET]: flat({ input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 }),
};

export const isModel = (name: string): name is Model =>
  Object.hasOwn(PRICES, name);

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
