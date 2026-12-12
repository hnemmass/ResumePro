import { describe, expect, test } from "vitest";
import { profileSchema } from "@/lib/profile/schema";

const profile = {
  version: 1,
  contact: { fullName: "Sam Rivera", email: "sam@example.test" },
  summary: { id: "s1", text: "Operations coordinator." },
  experience: [
    {
      id: "e1",
      title: "Operations coordinator",
      company: "Northwind",
      start: "2021-03",
      bullets: [{ id: "b1", text: "Responsible for weekly releases." }],
    },
  ],
};

describe("profileSchema", () => {
  test("accepts a profile and fills empty sections", () => {
    const parsed = profileSchema.parse(profile);

    expect(parsed.skills).toEqual([]);
    expect(parsed.languages).toEqual([]);
  });

  test("rejects two entries with the same id, which would blur sources", () => {
    const duplicate = { ...profile, skills: [{ id: "b1", name: "Ticketing" }] };

    expect(profileSchema.safeParse(duplicate).success).toBe(false);
  });

  test("rejects a bullet without an id", () => {
    const experience = [{ ...profile.experience[0], bullets: [{ text: "x" }] }];

    expect(profileSchema.safeParse({ ...profile, experience }).success).toBe(false);
  });

  test("rejects oversized text", () => {
    const summary = { id: "s1", text: "a".repeat(5001) };

    expect(profileSchema.safeParse({ ...profile, summary }).success).toBe(false);
  });

  test("rejects a date that is not year-month", () => {
    const experience = [{ ...profile.experience[0], start: "March 2021" }];

    expect(profileSchema.safeParse({ ...profile, experience }).success).toBe(false);
  });
});
