import { describe, expect, test } from "vitest";
import { estimatePercent } from "@/lib/progress/estimate";

const EXPECTED = 30_000;
const at = (ms: number) => estimatePercent(ms, EXPECTED);

describe("estimatePercent", () => {
  test("starts at nothing", () => {
    expect(at(0)).toBe(0);
  });

  test("reaches 80 in the usual time", () => {
    expect(at(EXPECTED / 2)).toBe(40);
    expect(at(EXPECTED)).toBe(80);
  });

  test("never falls, and stops at 95 however long the wait", () => {
    let last = 0;
    for (let ms = 0; ms <= EXPECTED * 20; ms += 500) {
      expect(at(ms)).toBeGreaterThanOrEqual(last);
      last = at(ms);
    }
    expect(last).toBe(95);
    expect(at(Number.MAX_SAFE_INTEGER)).toBe(95);
  });

  test("stays at nothing for a clock that went backwards", () => {
    expect(at(-1000)).toBe(0);
  });
});
