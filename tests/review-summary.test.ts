import { describe, expect, test } from "vitest";
import type { Requirement } from "@/lib/job/schema";
import { showRequirements, summarizeRequirements } from "@/lib/job/summary";
import { withSkill } from "@/lib/profile/add-skill";
import { emptyProfile } from "@/lib/profile/empty";

const claim = (text: string, status: Requirement["status"], importance: Requirement["importance"] = "must"): Requirement => ({
  id: text,
  text,
  importance,
  status,
  sourceIds: [],
});

describe("summarizeRequirements", () => {
  test("counts what is met and lists the rest by name", () => {
    const summary = summarizeRequirements([
      claim("Release coordination", "met"),
      claim("Scheduling", "met"),
      claim("Budget tracking", "missing", "nice"),
      claim("Vendor contracts", "unclear"),
    ]);
    expect(summary).toEqual({
      met: 2,
      total: 4,
      missing: ["Budget tracking"],
      unclear: ["Vendor contracts"],
    });
  });

  test("lists must-haves before nice-to-haves", () => {
    const summary = summarizeRequirements([
      claim("Budget tracking", "missing", "nice"),
      claim("Scheduling", "missing", "must"),
    ]);
    expect(summary.missing).toEqual(["Scheduling", "Budget tracking"]);
  });

  test("says nothing is met for an empty list", () => {
    expect(summarizeRequirements([])).toEqual({ met: 0, total: 0, missing: [], unclear: [] });
  });
});

describe("withSkill", () => {
  test("adds a trimmed skill with the given id", () => {
    const { profile, skillId } = withSkill(emptyProfile(), "  Budget tracking ", "new-id");
    expect(skillId).toBe("new-id");
    expect(profile.skills).toEqual([{ id: "new-id", name: "Budget tracking" }]);
  });

  test("keeps one skill when the same name is added again, in any case", () => {
    const start = { ...emptyProfile(), skills: [{ id: "k1", name: "Budget tracking" }] };
    const { profile, skillId } = withSkill(start, "budget TRACKING", "new-id");
    expect(skillId).toBe("k1");
    expect(profile).toBe(start);
  });

  test("leaves the profile it was given unchanged", () => {
    const start = emptyProfile();
    withSkill(start, "Scheduling", "new-id");
    expect(start.skills).toEqual([]);
  });
});

describe("showRequirements", () => {
  test("gives each met requirement its profile line, and drops lines no longer there", () => {
    const profile = { ...emptyProfile(), skills: [{ id: "k1", name: "Scheduling" }] };
    const shown = showRequirements(
      [
        { ...claim("Scheduling", "met"), sourceIds: ["k1"] },
        { ...claim("Budgets", "met"), sourceIds: ["gone"] },
      ],
      profile,
    );
    expect(shown[0]).toMatchObject({ status: "met", lines: ["Scheduling"] });
    // A claim with no source left is no longer called met.
    expect(shown[1]).toMatchObject({ status: "unclear", lines: [] });
  });
});
