/** How much of what a job post asks for the profile answers. */

import type { Requirement } from "@/lib/job/schema";

export const WEIGHT = { must: 2, nice: 1 };
// In halves, so that the sums stay whole numbers.
const HALVES = { met: 2, unclear: 1, missing: 0 };

/** Rounded down, so 100 means all of it. Null when nothing is asked for. */
export function matchPercentage(requirements: readonly Requirement[]): number | null {
  let asked = 0;
  let answered = 0;
  for (const { importance, status } of requirements) {
    asked += WEIGHT[importance] * HALVES.met;
    answered += WEIGHT[importance] * HALVES[status];
  }
  return asked === 0 ? null : Math.floor((answered * 100) / asked);
}
