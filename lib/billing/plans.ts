/**
 * The paid plan's options, from `docs/PLAN.md` section 5. The upgrade screen
 * shows them and checkout charges them, so a price changes here and nowhere
 * else.
 */
export const PLANS = {
  monthly: { label: "1 month", priceUsd: 12, months: 1 },
  quarterly: { label: "3 months", priceUsd: 29, months: 3 },
} as const;

export type PlanKey = keyof typeof PLANS;

export const PLAN_KEYS = Object.keys(PLANS) as PlanKey[];

export function isPlanKey(value: unknown): value is PlanKey {
  return typeof value === "string" && Object.hasOwn(PLANS, value);
}

/** Fair use on the paid plan: tailored resumes per person in 30 days. */
export const FAIR_USE_TAILORINGS = 50;
export const FAIR_USE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
