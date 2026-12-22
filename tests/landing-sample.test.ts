import { describe, expect, test } from "vitest";
import { matchPercentage } from "@/lib/job/match";
import {
  SAMPLE_CHANGES,
  SAMPLE_PROFILE,
  SAMPLE_REQUIREMENTS,
  acceptedChange,
} from "@/lib/landing/sample";

describe("the landing page's example", () => {
  test("shows the match the product would work out", () => {
    expect(matchPercentage(SAMPLE_REQUIREMENTS)).toBe(75);
  });

  test("follows the product's own rules on sources", () => {
    for (const claim of SAMPLE_REQUIREMENTS) {
      if (claim.status === "met") expect(claim.sourceIds.length).toBeGreaterThan(0);
      if (claim.status === "missing") expect(claim.sourceIds).toEqual([]);
      if (claim.status !== "met") expect(claim.note).toBeTruthy();
    }
    for (const change of SAMPLE_CHANGES) {
      expect(SAMPLE_PROFILE.lines[change.from]).toBeTruthy();
    }
  });

  test("never accepts a flagged change", () => {
    const flagged = SAMPLE_CHANGES.filter((change) => change.flag);
    expect(flagged.length).toBeGreaterThan(0);
    expect(flagged.every((change) => change.decision === "rejected")).toBe(true);
    expect(acceptedChange("calendar")).toBeUndefined();
  });

  test("numbers the changes in order", () => {
    expect(SAMPLE_CHANGES.map(({ number }) => number)).toEqual([1, 2, 3, 4]);
    expect(acceptedChange("releases")?.number).toBe(2);
  });
});
