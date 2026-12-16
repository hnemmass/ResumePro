import { describe, expect, test } from "vitest";
import { matchPercentage } from "@/lib/job/match";
import { checkSources, MAX_REQUIREMENTS, type Requirement } from "@/lib/job/schema";
import { profileSchema } from "@/lib/profile/schema";

const claim = (
  importance: Requirement["importance"],
  status: Requirement["status"],
  sourceIds: string[] = [],
): Requirement => ({ id: "r", text: "Release coordination", importance, status, sourceIds });

describe("matchPercentage", () => {
  test("is 100 when everything is met", () => {
    expect(matchPercentage([claim("must", "met"), claim("nice", "met")])).toBe(100);
  });

  test("is 0 when everything is missing", () => {
    expect(matchPercentage([claim("must", "missing"), claim("nice", "missing")])).toBe(0);
  });

  test("counts a must-have twice a nice-to-have", () => {
    expect(matchPercentage([claim("must", "met"), claim("nice", "missing")])).toBe(66);
    expect(matchPercentage([claim("must", "missing"), claim("nice", "met")])).toBe(33);
  });

  test("counts an unclear requirement as half", () => {
    expect(matchPercentage([claim("must", "unclear")])).toBe(50);
    expect(matchPercentage([claim("must", "met"), claim("nice", "unclear")])).toBe(83);
  });

  test("rounds down, so 100 always means all of it", () => {
    const requirements = [
      ...Array.from({ length: MAX_REQUIREMENTS - 1 }, () => claim("must", "met")),
      claim("nice", "unclear"),
    ];

    expect(matchPercentage(requirements)).toBe(99);
  });

  test("gives no figure for a post that asks for nothing", () => {
    expect(matchPercentage([])).toBeNull();
  });

  test("falls when a source line is removed from the profile", () => {
    const profileWith = (bullets: { id: string; text: string }[]) =>
      profileSchema.parse({
        version: 1,
        contact: { fullName: "Sam Rivera", email: "sam@example.test" },
        experience: [{ id: "e1", title: "Coordinator", company: "Northwind", bullets }],
      });
    const requirements = [claim("must", "met", ["b1"])];
    const before = profileWith([{ id: "b1", text: "Ran weekly releases." }]);

    expect(matchPercentage(checkSources(requirements, before))).toBe(100);
    expect(matchPercentage(checkSources(requirements, profileWith([])))).toBe(50);
  });
});
