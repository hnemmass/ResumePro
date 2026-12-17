import { describe, expect, test } from "vitest";
import { profileSchema, type Profile } from "@/lib/profile/schema";
import { applyChanges, type Decided } from "@/lib/tailoring/apply";
import {
  applyEdits,
  editsSchema,
  editWarnings,
  NO_EDITS,
  recordEdit,
  type Edits,
} from "@/lib/tailoring/edits";

const snapshot = profileSchema.parse({
  version: 1,
  contact: { fullName: "Sam Rivera", email: "sam@example.test", phone: "123" },
  summary: { id: "s1", text: "Planner." },
  experience: [
    {
      id: "e1",
      title: "Coordinator",
      company: "Northwind",
      end: "2024",
      bullets: [
        { id: "b1", text: "Ran weekly releases." },
        { id: "b2", text: "Kept the calendar." },
      ],
    },
  ],
  education: [{ id: "d1", school: "Lakeside", qualification: "BA" }],
  skills: [
    { id: "k1", name: "Ticketing" },
    { id: "k2", name: "Scheduling" },
  ],
  projects: [{ id: "p1", name: "Intranet", bullets: [{ id: "b3", text: "Moved pages." }] }],
  certifications: [{ id: "c1", name: "Scrum", issuer: "Alliance" }],
  languages: [{ id: "l1", name: "French" }],
});

/** The person changes the resume they see; what is stored is laid over `base`. */
function edit(
  change: (shown: Profile) => Profile,
  edits: Edits = NO_EDITS,
  base: Profile = snapshot,
): Edits {
  const shown = applyEdits(base, edits);
  return recordEdit(edits, shown, change(shown));
}

const rewrite: Decided = {
  kind: "REWRITE",
  targetId: "b1",
  after: "Coordinated weekly releases.",
  sourceIds: ["b1"],
  decision: "ACCEPTED",
};
const onlyFirstBullet: Decided = {
  kind: "ORDER_BULLETS",
  targetId: "e1",
  after: "",
  sourceIds: ["b1"],
  decision: "ACCEPTED",
};

type Bullet = Profile["experience"][number]["bullets"][number];

const withBullets = (
  profile: Profile,
  change: (bullets: Bullet[]) => Bullet[],
): Profile => ({
  ...profile,
  experience: profile.experience.map((job) => ({ ...job, bullets: change(job.bullets) })),
});

const retext = (id: string, text: string) => (profile: Profile) =>
  withBullets(profile, (bullets) => bullets.map((b) => (b.id === id ? { ...b, text } : b)));

const texts = (profile: Profile) => profile.experience[0].bullets.map((b) => b.text);

test("no edits change nothing, and nothing done records nothing", () => {
  expect(applyEdits(snapshot, NO_EDITS)).toEqual(snapshot);
  expect(edit((shown) => shown)).toEqual(NO_EDITS);
});

describe("every section", () => {
  const sections = [
    "experience",
    "education",
    "skills",
    "projects",
    "certifications",
    "languages",
  ] as const;

  test.each(sections)("can be added to and removed from: %s", (section) => {
    const [first] = snapshot[section];
    const added = { ...first, id: "new", ...("bullets" in first ? { bullets: [] } : {}) };

    const more = edit((shown) => ({ ...shown, [section]: [...shown[section], added] }));
    expect(applyEdits(snapshot, more)[section].map((item) => item.id)).toEqual([
      ...snapshot[section].map((item) => item.id),
      "new",
    ]);

    const fewer = edit((shown) => ({
      ...shown,
      [section]: shown[section].filter((item) => item.id !== first.id),
    }));
    expect(applyEdits(snapshot, fewer)[section]).toHaveLength(snapshot[section].length - 1);
  });

  test.each([
    ["experience", { title: "Lead" }],
    ["education", { school: "Hillside" }],
    ["skills", { name: "Planning" }],
    ["projects", { name: "Portal" }],
    ["certifications", { issuer: "Guild" }],
    ["languages", { level: "Fluent" }],
  ] as const)("can be edited: %s", (section, changes) => {
    const edits = edit((shown) => ({
      ...shown,
      [section]: shown[section].map((item, index) => (index ? item : { ...item, ...changes })),
    }));

    expect(applyEdits(snapshot, edits)[section][0]).toMatchObject(changes);
  });

  test("contact and summary can be edited and cleared", () => {
    const edits = edit((shown) => ({
      ...shown,
      contact: { ...shown.contact, fullName: "S. Rivera", phone: undefined, links: ["a.test"] },
      summary: undefined,
    }));

    const result = applyEdits(snapshot, edits);
    expect(result.contact).toMatchObject({ fullName: "S. Rivera", links: ["a.test"] });
    expect(result.contact.phone).toBeUndefined();
    expect(result.summary).toBeUndefined();
  });

  test("only the edited contact details stop following the profile", () => {
    const edits = edit((shown) => ({ ...shown, contact: { ...shown.contact, phone: "999" } }));
    const moved = { ...snapshot, contact: { ...snapshot.contact, email: "new@example.test" } };

    expect(applyEdits(moved, edits).contact).toMatchObject({
      phone: "999",
      email: "new@example.test",
    });
  });

  test("a date can be cleared", () => {
    const edits = edit((shown) => ({
      ...shown,
      experience: shown.experience.map((job) => ({ ...job, current: true, end: undefined })),
    }));

    const [job] = applyEdits(snapshot, edits).experience;
    expect(job.current).toBe(true);
    expect(job.end).toBeUndefined();
  });
});

describe("bullets", () => {
  test("can be added, edited, removed and moved", () => {
    let edits = edit((shown) =>
      withBullets(shown, (bullets) => [...bullets, { id: "n1", text: "" }]),
    );
    edits = edit(retext("n1", "Booked rooms."), edits);
    edits = edit((shown) => withBullets(shown, (b) => b.filter((x) => x.id !== "b2")), edits);
    edits = edit((shown) => withBullets(shown, (b) => [...b].reverse()), edits);

    expect(texts(applyEdits(snapshot, edits))).toEqual(["Booked rooms.", "Ran weekly releases."]);
  });

  test("an added bullet that is removed leaves no trace", () => {
    let edits = edit((shown) =>
      withBullets(shown, (bullets) => [...bullets, { id: "n1", text: "x" }]),
    );
    edits = edit((shown) => withBullets(shown, (b) => b.filter((x) => x.id !== "n1")), edits);

    expect(applyEdits(snapshot, edits)).toEqual(snapshot);
    expect(edits.removed).toEqual([]);
  });
});

describe("edits over decisions", () => {
  test("an edit wins over a rewrite, whether accepted before or after it", () => {
    const edits = edit(retext("b1", "My own words."));

    for (const decision of ["ACCEPTED", "REJECTED", "PENDING"] as const) {
      const base = applyChanges(snapshot, [{ ...rewrite, decision }]);
      expect(texts(applyEdits(base, edits))[0]).toBe("My own words.");
    }
  });

  test("an edit on one line leaves the other changes working", () => {
    const edits = edit(retext("b2", "Kept the team calendar."));
    const base = applyChanges(snapshot, [rewrite]);

    expect(texts(applyEdits(base, edits))).toEqual([
      "Coordinated weekly releases.",
      "Kept the team calendar.",
    ]);
  });

  test("a removal survives a change that left the line out and is then undone", () => {
    const base = applyChanges(snapshot, [onlyFirstBullet]);
    let edits = edit(retext("b1", "Mine."), NO_EDITS, base);
    edits = edit((shown) => ({ ...shown, skills: shown.skills.slice(1) }), edits, base);

    const undone = applyEdits(snapshot, edits);
    expect(texts(undone)).toEqual(["Mine.", "Kept the calendar."]);
    expect(undone.skills.map((skill) => skill.id)).toEqual(["k2"]);
  });

  test("the inputs are not mutated", () => {
    const before = structuredClone(snapshot);
    const edits = edit(retext("b1", "Mine."));
    const stored = structuredClone(edits);

    applyEdits(snapshot, edit((shown) => ({ ...shown, skills: [] }), edits));

    expect(snapshot).toEqual(before);
    expect(edits).toEqual(stored);
  });
});

describe("editsSchema", () => {
  test("accepts what the editor records", () => {
    const edits = edit((shown) => ({
      ...retext("b1", "Mine.")(shown),
      skills: [...shown.skills].reverse(),
    }));

    expect(editsSchema.parse(edits)).toEqual(edits);
  });

  test.each([
    ["text over the limit", { fields: { b1: { text: "x".repeat(5001) } } }],
    ["a name over the limit", { added: { skills: [{ id: "n", name: "x".repeat(201) }] } }],
    ["a date that is no date", { fields: { e1: { end: "soon" } } }],
    ["too many removals", { removed: Array.from({ length: 2001 }, (_, n) => `r${n}`) }],
  ])("refuses %s", (_, part) => {
    expect(editsSchema.safeParse({ ...NO_EDITS, ...part }).success).toBe(false);
  });

  test("drops what an edit may not change", () => {
    const parsed = editsSchema.parse({ ...NO_EDITS, fields: { e1: { id: "other" } } });

    expect(parsed.fields.e1).toEqual({});
  });
});

describe("editWarnings", () => {
  test("warns about a number or tool that the sources lack", () => {
    let edits = edit(retext("b1", "Ran weekly releases for 90 teams."));
    edits = edit(
      (shown) => ({ ...shown, skills: [...shown.skills, { id: "n", name: "Kubernetes" }] }),
      edits,
    );

    expect(editWarnings(snapshot, edits).map((warning) => warning.flag)).toEqual([
      expect.stringContaining("90"),
      expect.stringContaining("Kubernetes"),
    ]);
  });

  test("says nothing about an edit that adds no claim", () => {
    let edits = edit(retext("b1", "Ran releases weekly."));
    edits = edit((shown) => ({ ...shown, summary: { id: "s1", text: "A planner." } }), edits);

    expect(editWarnings(snapshot, edits)).toEqual([]);
  });

  test("says nothing about a line that was removed again", () => {
    let edits = edit(retext("b1", "Ran 90 releases."));
    edits = edit((shown) => withBullets(shown, (b) => b.filter((x) => x.id !== "b1")), edits);

    expect(editWarnings(snapshot, edits)).toEqual([]);
  });
});
