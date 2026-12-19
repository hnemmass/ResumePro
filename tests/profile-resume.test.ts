import { describe, expect, it } from "vitest";
import { emptyProfile } from "@/lib/profile/empty";
import { resumeContent } from "@/lib/profile/resume";
import type { Profile } from "@/lib/profile/schema";

const profileWith = (part: Partial<Profile>): Profile => ({ ...emptyProfile(), ...part });

const sectionOf = (profile: Profile, title: string) =>
  resumeContent(profile).sections.find((section) => section.title === title);

describe("resume content", () => {
  it("is empty for a new profile", () => {
    expect(resumeContent(emptyProfile())).toEqual({ name: "", contact: [], sections: [] });
  });

  it("lists only the contact details that were typed", () => {
    const profile = profileWith({
      contact: {
        fullName: " Sam Rivera ",
        email: "sam@example.test",
        phone: "  ",
        location: "Leeds",
        links: ["example.test/sam"],
      },
    });

    const content = resumeContent(profile);

    expect(content.name).toBe("Sam Rivera");
    expect(content.contact).toEqual(["sam@example.test", "Leeds", "example.test/sam"]);
  });

  it("orders sections as the editor does", () => {
    const profile = profileWith({
      languages: [{ id: "l", name: "French" }],
      projects: [{ id: "p", name: "Handbook", bullets: [] }],
      skills: [{ id: "s", name: "Ticketing" }],
      education: [{ id: "e", school: "City College", qualification: "" }],
      certifications: [{ id: "c", name: "Scrum basics" }],
      experience: [{ id: "x", title: "Coordinator", company: "", bullets: [] }],
      summary: { id: "m", text: "Five years in software teams." },
    });

    expect(resumeContent(profile).sections.map((section) => section.title)).toEqual([
      "Summary",
      "Experience",
      "Education",
      "Skills",
      "Projects",
      "Certifications",
      "Languages",
    ]);
  });

  it("shows a job with its dates and drops blank bullets", () => {
    const profile = profileWith({
      experience: [
        {
          id: "x",
          title: "Coordinator",
          company: "Northwind",
          start: "2021-03",
          current: true,
          bullets: [
            { id: "b1", text: "Ran weekly releases." },
            { id: "b2", text: "  " },
          ],
        },
      ],
    });

    expect(sectionOf(profile, "Experience")?.entries).toEqual([
      {
        id: "x",
        heading: "Coordinator",
        detail: "Northwind",
        dates: "Mar 2021 – Present",
        bullets: [{ id: "b1", text: "Ran weekly releases." }],
      },
    ]);
  });

  it("leaves out entries that were added and left blank", () => {
    const profile = profileWith({
      summary: { id: "m", text: "   " },
      experience: [{ id: "x", title: "", company: " ", bullets: [{ id: "b", text: "" }] }],
      education: [{ id: "e", school: "", qualification: "" }],
      skills: [{ id: "s", name: " " }],
      projects: [{ id: "p", name: "", bullets: [] }],
      certifications: [{ id: "c", name: "" }],
      languages: [{ id: "l", name: "", level: "Fluent" }],
    });

    expect(resumeContent(profile).sections).toEqual([]);
  });

  it("keeps a bullet typed before its job has a title", () => {
    const profile = profileWith({
      experience: [
        { id: "x", title: "", company: "", bullets: [{ id: "b", text: "Ran releases." }] },
      ],
    });

    expect(sectionOf(profile, "Experience")?.entries).toHaveLength(1);
  });

  it("joins skills and languages into one line each", () => {
    const profile = profileWith({
      skills: [
        { id: "s1", name: "Ticketing" },
        { id: "s2", name: "" },
        { id: "s3", name: "Documentation" },
      ],
      languages: [
        { id: "l1", name: "English" },
        { id: "l2", name: "French", level: "Conversational" },
      ],
    });

    expect(sectionOf(profile, "Skills")?.text).toBe("Ticketing, Documentation");
    expect(sectionOf(profile, "Languages")?.text).toBe("English, French (Conversational)");
  });

  it("shows education, certifications and projects", () => {
    const profile = profileWith({
      education: [
        { id: "e", school: "City College", qualification: "BSc Computing", start: "2016", end: "2019" },
      ],
      certifications: [{ id: "c", name: "Scrum basics", issuer: "Northwind Academy", date: "2022-05" }],
      projects: [{ id: "p", name: "Handbook", bullets: [{ id: "b", text: "Wrote the docs." }] }],
    });

    expect(sectionOf(profile, "Education")?.entries).toEqual([
      { id: "e", heading: "BSc Computing", detail: "City College", dates: "2016 – 2019", bullets: [] },
    ]);
    expect(sectionOf(profile, "Certifications")?.entries).toEqual([
      { id: "c", heading: "Scrum basics", detail: "Northwind Academy", dates: "May 2022", bullets: [] },
    ]);
    expect(sectionOf(profile, "Projects")?.entries[0].bullets).toEqual([
      { id: "b", text: "Wrote the docs." },
    ]);
  });
});

it("spacing inside a line is one space, and only the summary keeps its lines", () => {
  const profile = profileWith({
    contact: { fullName: "Sam  Rivera", email: "", links: [] },
    summary: { id: "s1", text: "Planner.\nOf    releases." },
    experience: [{ id: "e1", title: "Lead", company: "Contoso", current: false, bullets: [{ id: "b1", text: "Ran\n\n releases." }] }],
  });

  const { name, sections } = resumeContent(profile);

  expect(name).toBe("Sam Rivera");
  expect(sections[0].text).toBe("Planner.\nOf releases.");
  expect(sections[1].entries[0].bullets[0].text).toBe("Ran releases.");
});
