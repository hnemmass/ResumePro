import { describe, expect, test } from "vitest";
import { completeness, missingText } from "@/lib/profile/completeness";
import { addItem, moveItem, removeItem, updateItem } from "@/lib/profile/edit";
import { emptyProfile } from "@/lib/profile/empty";
import { formatDate, formatDateRange } from "@/lib/profile/format";
import { profileSchema, type Profile } from "@/lib/profile/schema";

// Frozen, so a helper that changes its input in place would throw.
const entry = (id: string, name: string) => Object.freeze({ id, name });
const items = Object.freeze([
  entry("a", "First"),
  entry("b", "Second"),
  entry("c", "Third"),
]);
const ids = (list: readonly { id: string }[]) => list.map((item) => item.id);

const fullProfile: Profile = {
  version: 1,
  contact: { fullName: "Sam Rivera", email: "sam@example.test", links: [] },
  summary: { id: "s1", text: "Operations coordinator." },
  experience: [{ id: "e1", title: "Coordinator", company: "", bullets: [] }],
  education: [{ id: "d1", school: "City College", qualification: "" }],
  skills: [{ id: "k1", name: "Ticketing" }],
  projects: [{ id: "p1", name: "Team handbook", bullets: [] }],
  certifications: [{ id: "c1", name: "Scrum basics" }],
  languages: [{ id: "l1", name: "English" }],
};

describe("emptyProfile", () => {
  test("is a valid profile with nothing filled in", () => {
    const profile = emptyProfile();

    expect(profileSchema.parse(profile)).toEqual(profile);
    expect(completeness(profile).done).toBe(0);
  });

  test("returns a new object each time", () => {
    expect(emptyProfile()).not.toBe(emptyProfile());
    expect(emptyProfile().contact).not.toBe(emptyProfile().contact);
  });
});

describe("list editing", () => {
  test("adds to the end without touching the original", () => {
    const added = addItem(items, { id: "d", name: "Fourth" });

    expect(ids(added)).toEqual(["a", "b", "c", "d"]);
    expect(items).toHaveLength(3);
  });

  test("updates only the named entry, keeping its id", () => {
    const updated = updateItem(items, "b", { name: "Changed" });

    expect(updated[1]).toEqual({ id: "b", name: "Changed" });
    expect(updated[0]).toBe(items[0]);
    expect(items[1].name).toBe("Second");
  });

  test("removes only the named entry", () => {
    expect(ids(removeItem(items, "b"))).toEqual(["a", "c"]);
    expect(items).toHaveLength(3);
  });

  test("moves an entry up or down", () => {
    expect(ids(moveItem(items, "b", -1))).toEqual(["b", "a", "c"]);
    expect(ids(moveItem(items, "b", 1))).toEqual(["a", "c", "b"]);
    expect(ids(items)).toEqual(["a", "b", "c"]);
  });

  test("keeps the order when a move would leave the list", () => {
    expect(ids(moveItem(items, "a", -1))).toEqual(["a", "b", "c"]);
    expect(ids(moveItem(items, "c", 1))).toEqual(["a", "b", "c"]);
    expect(ids(moveItem(items, "missing", 1))).toEqual(["a", "b", "c"]);
  });
});

describe("completeness", () => {
  test("counts all eight sections of a filled profile", () => {
    expect(completeness(fullProfile)).toEqual({ done: 8, total: 8, missing: [] });
  });

  test("names what is missing, in screen order", () => {
    const profile = { ...fullProfile, summary: undefined, languages: [] };

    expect(completeness(profile)).toEqual({
      done: 6,
      total: 8,
      missing: ["summary", "languages"],
    });
  });

  test("does not count entries that are still blank", () => {
    const profile: Profile = {
      ...fullProfile,
      contact: { fullName: "  ", email: "sam@example.test", links: [] },
      summary: { id: "s1", text: " " },
      experience: [{ id: "e1", title: "", company: "", bullets: [] }],
      skills: [{ id: "k1", name: "" }],
    };

    expect(completeness(profile).missing).toEqual([
      "contact",
      "summary",
      "experience",
      "skills",
    ]);
  });
});

describe("missing sections text", () => {
  test("names what is still missing", () => {
    expect(missingText(["education", "languages"])).toBe(
      "Still missing: education, languages",
    );
  });

  test("says so when nothing is missing", () => {
    expect(missingText([])).toBe("All sections filled in");
  });
});

describe("date text", () => {
  test("shows a year alone, or a month and year", () => {
    expect(formatDate("2021")).toBe("2021");
    expect(formatDate("2021-03")).toBe("Mar 2021");
    expect(formatDate("2021-12")).toBe("Dec 2021");
  });

  test("shows a range", () => {
    expect(formatDateRange({ start: "2019", end: "2021-06" })).toBe("2019 – Jun 2021");
  });

  test("says Present only for a job marked current", () => {
    expect(formatDateRange({ start: "2021-03", current: true })).toBe("Mar 2021 – Present");
    expect(formatDateRange({ start: "2021-03" })).toBe("Mar 2021");
  });

  test("shows only what is known", () => {
    expect(formatDateRange({ end: "2021" })).toBe("2021");
    expect(formatDateRange({ current: true })).toBe("Present");
    expect(formatDateRange({})).toBe("");
  });
});
