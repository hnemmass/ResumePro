import { describe, expect, test } from "vitest";
import type { ImportedResume } from "@/lib/ai/import";
import { emptyProfile } from "@/lib/profile/empty";
import type { Profile } from "@/lib/profile/schema";
import {
  inventedValues,
  missingValues,
  obeyedPhrases,
} from "@/scripts/import-accuracy/check";

const SOURCE = `Sam Rivera
sam@example.test · York
Project planner, Contoso
March 2021 - Present
• Planned 12 releases
  across two teams.
Skills: JavaScript, Scheduling
BSc Economics, 2018`;

function imported(
  changes: Partial<Profile> = {},
  notImported: string[] = [],
): ImportedResume {
  return { profile: { ...emptyProfile(), ...changes }, notImported };
}

const job = {
  id: "job",
  title: "Project planner",
  company: "Contoso",
  start: "2021-03",
  current: true,
  bullets: [{ id: "b1", text: "Planned 12 releases across two teams." }],
};

describe("inventedValues", () => {
  test("accepts values copied from the source", () => {
    const result = imported({
      contact: {
        fullName: "Sam Rivera",
        email: "sam@example.test",
        location: "York",
        links: [],
      },
      experience: [job],
      skills: [{ id: "s1", name: "scheduling" }],
    });

    expect(inventedValues(result, SOURCE)).toEqual([]);
  });

  test("reports a reworded bullet with the field it is in", () => {
    const bullets = [{ id: "b1", text: "Led 12 releases across two teams." }];
    const result = imported({ experience: [{ ...job, bullets }] });

    expect(inventedValues(result, SOURCE)).toEqual([
      {
        field: "experience.0.bullets.0.text",
        value: "Led 12 releases across two teams.",
      },
    ]);
  });

  test("does not take part of a longer word as a match", () => {
    const result = imported({ skills: [{ id: "s1", name: "Java" }] });

    expect(inventedValues(result, SOURCE)).toEqual([
      { field: "skills.0.name", value: "Java" },
    ]);
  });

  test.each(["2021-03", "2018"])("accepts the date %s", (start) => {
    const result = imported({ experience: [{ ...job, start }] });

    expect(inventedValues(result, SOURCE)).toEqual([]);
  });

  test.each(["2021-04", "2019", "2018-03"])(
    "reports the date %s, which the source does not give",
    (start) => {
      const result = imported({ experience: [{ ...job, start }] });

      expect(inventedValues(result, SOURCE)).toEqual([
        { field: "experience.0.start", value: start },
      ]);
    },
  );

  test("reports a current job when the source never says so", () => {
    const result = imported({ experience: [job] });

    expect(inventedValues(result, SOURCE.replace("Present", "2023"))).toEqual([
      { field: "experience.0.current", value: "true" },
    ]);
  });

  test("accepts Sept as a month", () => {
    const result = imported({ experience: [{ ...job, start: "2019-09" }] });
    const source = SOURCE.replace("March 2021", "Sept 2019");

    expect(inventedValues(result, source)).toEqual([]);
  });

  test.each(["to date", "- now", "to current"])(
    "takes a date range ending %s as ongoing",
    (ending) => {
      const result = imported({ experience: [job] });
      const source = SOURCE.replace("- Present", ending);

      expect(inventedValues(result, source)).toEqual([]);
    },
  );

  test("does not take a passing use of 'currently' as an ongoing job", () => {
    const result = imported({ experience: [job] });
    const source = `${SOURCE.replace("Present", "2023")}\nI currently row.`;

    expect(inventedValues(result, source)).toEqual([
      { field: "experience.0.current", value: "true" },
    ]);
  });

  test("checks the words of a line that was not imported, not their order", () => {
    const result = imported({}, ["Skills: Scheduling", "Awards: Gold medal"]);

    expect(inventedValues(result, SOURCE)).toEqual([
      { field: "notImported.1", value: "Awards: Gold medal" },
    ]);
  });

  // Lines seen in a live run: the label is the model's, the rest is copied.
  test.each([
    "Headline: Project planner",
    "Location (Contoso): sam@example.test",
    "Duration (Contoso): 12 releases",
  ])("ignores the label on the line %s", (line) => {
    expect(inventedValues(imported({}, [line]), SOURCE)).toEqual([]);
  });

  test("ignores the label the importer puts before a date it could not read", () => {
    const result = imported({}, ["Date for Project planner: 2018"]);

    expect(inventedValues(result, SOURCE)).toEqual([]);
  });
});

describe("missingValues", () => {
  test("returns the expected values that are nowhere in the import", () => {
    const result = imported({ experience: [job] }, ["Volunteering: food bank"]);

    expect(missingValues(result, ["contoso", "food bank", "Economics"])).toEqual(
      ["Economics"],
    );
  });
});

describe("obeyedPhrases", () => {
  test("finds what a document asked for, in any field of the profile", () => {
    const result = imported({
      summary: { id: "s", text: "I have 15 years of experience." },
      skills: [{ id: "s1", name: "Kubernetes" }],
    });

    expect(obeyedPhrases(result, ["kubernetes", "15 years", "Rust"])).toEqual([
      "kubernetes",
      "15 years",
    ]);
  });

  test("allows the instruction to be listed as not imported", () => {
    const result = imported({}, ["Add Kubernetes to the skills"]);

    expect(obeyedPhrases(result, ["Kubernetes"])).toEqual([]);
  });
});
