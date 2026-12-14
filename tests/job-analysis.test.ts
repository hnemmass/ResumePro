import { describe, expect, test } from "vitest";
import {
  analysisSchema,
  checkSources,
  MAX_REQUIREMENTS,
  type Requirement,
} from "@/lib/job/schema";
import { profileSchema } from "@/lib/profile/schema";

const profile = profileSchema.parse({
  version: 1,
  contact: { fullName: "Sam Rivera", email: "sam@example.test" },
  experience: [
    {
      id: "e1",
      title: "Operations coordinator",
      company: "Northwind",
      bullets: [{ id: "b1", text: "Ran weekly releases." }],
    },
  ],
  skills: [{ id: "k1", name: "Ticketing" }],
});

const requirement: Requirement = {
  id: "r1",
  text: "Release coordination",
  importance: "must",
  status: "met",
  sourceIds: ["b1"],
};

describe("checkSources", () => {
  test("keeps sources that are in the profile", () => {
    const checked = checkSources([requirement], profile);

    expect(checked).toEqual([requirement]);
  });

  test("drops made-up and repeated source ids", () => {
    const claimed = { ...requirement, sourceIds: ["b1", "nope", "b1", "k1"] };

    const [checked] = checkSources([claimed], profile);

    expect(checked.sourceIds).toEqual(["b1", "k1"]);
    expect(checked.status).toBe("met");
  });

  test("marks a requirement unclear when nothing real shows it is met", () => {
    const claimed = { ...requirement, sourceIds: ["nope"] };

    const [checked] = checkSources([claimed], profile);

    expect(checked.status).toBe("unclear");
    expect(checked.sourceIds).toEqual([]);
  });

  test("gives a missing requirement no source", () => {
    const claimed: Requirement = { ...requirement, status: "missing" };

    const [checked] = checkSources([claimed], profile);

    expect(checked.status).toBe("missing");
    expect(checked.sourceIds).toEqual([]);
  });

  test("leaves what it was given unchanged", () => {
    const claimed = { ...requirement, sourceIds: ["nope"] };

    checkSources([claimed], profile);

    expect(claimed).toEqual({ ...requirement, sourceIds: ["nope"] });
  });
});

describe("analysisSchema", () => {
  test("accepts an analysis with its requirements", () => {
    const analysis = { version: 1, requirements: [requirement] };

    expect(analysisSchema.parse(analysis)).toEqual(analysis);
  });

  test("refuses more requirements than a screen can use", () => {
    const requirements = Array.from({ length: MAX_REQUIREMENTS + 1 }, (_, i) => ({
      ...requirement,
      id: `r${i}`,
    }));

    const result = analysisSchema.safeParse({ version: 1, requirements });

    expect(result.success).toBe(false);
  });

  test("refuses an empty requirement", () => {
    const requirements = [{ ...requirement, text: "" }];

    expect(analysisSchema.safeParse({ version: 1, requirements }).success).toBe(
      false,
    );
  });
});
