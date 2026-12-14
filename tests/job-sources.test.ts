import { describe, expect, test } from "vitest";
import { sourceLines } from "@/lib/job/sources";
import { profileSchema } from "@/lib/profile/schema";

const profile = profileSchema.parse({
  version: 1,
  contact: { fullName: "Sam Rivera", email: "sam@example.test" },
  summary: { id: "s1", text: "Operations coordinator." },
  experience: [
    {
      id: "e1",
      title: "Coordinator",
      company: "Northwind",
      bullets: [{ id: "b1", text: "Ran weekly releases." }],
    },
  ],
  education: [{ id: "d1", school: "Fabrikam College", qualification: "" }],
  skills: [{ id: "k1", name: "Ticketing" }],
  projects: [{ id: "p1", name: "Release board", bullets: [{ id: "b2", text: "Built it." }] }],
  certifications: [{ id: "c1", name: "PSM I", issuer: "Scrum.org" }],
  languages: [{ id: "l1", name: "French", level: "Fluent" }],
});

describe("sourceLines", () => {
  test("gives the profile's own words for every id", () => {
    const lines = sourceLines(profile);

    expect(Object.fromEntries(lines)).toEqual({
      s1: "Operations coordinator.",
      e1: "Coordinator, Northwind",
      b1: "Ran weekly releases.",
      d1: "Fabrikam College",
      k1: "Ticketing",
      p1: "Release board",
      b2: "Built it.",
      c1: "PSM I, Scrum.org",
      l1: "French, Fluent",
    });
  });
});
