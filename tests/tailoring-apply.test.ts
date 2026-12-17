import { describe, expect, test } from "vitest";
import { profileSchema } from "@/lib/profile/schema";
import { applyChanges, type Decided } from "@/lib/tailoring/apply";

const snapshot = profileSchema.parse({
  version: 1,
  contact: { fullName: "Sam Rivera", email: "" },
  summary: { id: "s1", text: "Planner." },
  experience: [
    {
      id: "e1",
      title: "Operations coordinator",
      company: "Northwind",
      bullets: [
        { id: "b1", text: "Ran weekly releases." },
        { id: "b2", text: "Kept the calendar." },
      ],
    },
  ],
  skills: [
    { id: "k1", name: "Ticketing" },
    { id: "k2", name: "Scheduling" },
  ],
  projects: [
    { id: "p1", name: "Intranet", bullets: [{ id: "b3", text: "Moved pages." }] },
    { id: "p2", name: "Rota", bullets: [] },
  ],
});

const rewrite = (
  targetId: string,
  after: string,
  decision: Decided["decision"] = "ACCEPTED",
): Decided => ({ kind: "REWRITE", targetId, after, sourceIds: [targetId], decision });

const order = (
  kind: Exclude<Decided["kind"], "REWRITE">,
  targetId: string,
  sourceIds: string[],
  decision: Decided["decision"] = "ACCEPTED",
): Decided => ({ kind, targetId, after: "", sourceIds, decision });

const bulletTexts = (changes: Decided[]) =>
  applyChanges(snapshot, changes).experience[0].bullets.map((b) => b.text);

describe("applyChanges", () => {
  test.each(["PENDING", "REJECTED"] as const)(
    "changes nothing for %s decisions",
    (decision) => {
      const tailored = applyChanges(snapshot, [
        rewrite("s1", "Release planner.", decision),
        order("ORDER_SKILLS", "skills", ["k2"], decision),
      ]);

      expect(tailored).toEqual(snapshot);
    },
  );

  test("rewrites the summary, a job's bullet and a project's bullet", () => {
    const tailored = applyChanges(snapshot, [
      rewrite("s1", "Release planner."),
      rewrite("b1", "Coordinated weekly releases."),
      rewrite("b3", "Moved the intranet pages."),
    ]);

    expect(tailored.summary).toEqual({ id: "s1", text: "Release planner." });
    expect(tailored.experience[0].bullets[0]).toEqual({
      id: "b1",
      text: "Coordinated weekly releases.",
    });
    expect(tailored.projects[0].bullets[0].text).toBe("Moved the intranet pages.");
  });

  test("applies a rewrite and a reorder of the same list together", () => {
    const changes = [
      order("ORDER_BULLETS", "e1", ["b2", "b1"]),
      rewrite("b1", "Coordinated weekly releases."),
    ];

    expect(bulletTexts(changes)).toEqual([
      "Kept the calendar.",
      "Coordinated weekly releases.",
    ]);
  });

  test("leaves out a rewritten line that an accepted order drops", () => {
    const changes = [
      rewrite("b1", "Coordinated weekly releases."),
      order("ORDER_BULLETS", "e1", ["b2"]),
    ];

    expect(bulletTexts(changes)).toEqual(["Kept the calendar."]);
  });

  test("reorders and shortens skills and projects", () => {
    const tailored = applyChanges(snapshot, [
      order("ORDER_SKILLS", "skills", ["k2"]),
      order("ORDER_PROJECTS", "projects", ["p2", "p1"]),
    ]);

    expect(tailored.skills.map((s) => s.id)).toEqual(["k2"]);
    expect(tailored.projects.map((p) => p.id)).toEqual(["p2", "p1"]);
  });

  test("keeps a rewrite of a project's bullet when projects are reordered", () => {
    const tailored = applyChanges(snapshot, [
      rewrite("b3", "Moved the intranet pages."),
      order("ORDER_PROJECTS", "projects", ["p2", "p1"]),
    ]);

    expect(tailored.projects[1].bullets[0].text).toBe("Moved the intranet pages.");
  });

  test("ignores ids the profile does not have", () => {
    const tailored = applyChanges(snapshot, [
      rewrite("gone", "Anything."),
      order("ORDER_BULLETS", "gone", ["b1"]),
      order("ORDER_SKILLS", "skills", ["gone", "k1", "k2"]),
    ]);

    expect(tailored).toEqual(snapshot);
  });

  test("does not mutate the snapshot", () => {
    const before = structuredClone(snapshot);

    applyChanges(snapshot, [
      rewrite("s1", "Release planner."),
      order("ORDER_BULLETS", "e1", ["b2"]),
      order("ORDER_SKILLS", "skills", ["k2"]),
    ]);

    expect(snapshot).toEqual(before);
  });
});
