/** Where the bar stands when a wait has taken as long as it usually does. */
const AT_USUAL_TIME = 80;
/** Never passed by guessing: 100% means the result is here. */
const CEILING = 95;

/** A guess at how far along a wait is, for work that reports no progress. */
export function estimatePercent(elapsedMs: number, expectedMs: number): number {
  const share = Math.max(0, elapsedMs) / expectedMs;
  if (share <= 1) return Math.floor(AT_USUAL_TIME * share);
  // Creeps towards the ceiling, so a long wait still moves at first.
  const late = (CEILING - AT_USUAL_TIME) * (1 - Math.exp(1 - share));
  return Math.round(AT_USUAL_TIME + late);
}
