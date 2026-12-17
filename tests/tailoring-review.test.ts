import { describe, expect, test } from "vitest";
import { profileSchema } from "@/lib/profile/schema";
import type { ProposedChange } from "@/lib/tailoring/changes";
import { reviewChanges } from "@/lib/tailoring/review";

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
  projects: [{ id: "p1", name: "Intranet", bullets: [{ id: "b3", text: "Moved pages." }] }],
});

function change(overrides: Partial<ProposedChange>): ProposedChange {
  return {
    kind: "REWRITE",
    targetId: "b1",
    before: "Ran weekly releases.",
    after: "Coordinated weekly releases.",
    reason: "Uses the post's word",
    sourceIds: ["b1"],
    flag: null,
    requirementIds: [],
    ...overrides,
  };
}

const review = (overrides: Partial<ProposedChange>) =>
  reviewChanges([{ id: "c1", ...change(overrides) }], snapshot)[0];

describe("reviewChanges", () => {
  test("names the job a rewritten bullet is under and shows its source lines", () => {
    expect(review({ sourceIds: ["b1", "e1"], flag: "New number: 40" })).toEqual({
      id: "c1",
      kind: "REWRITE",
      heading: "Bullet under Operations coordinator, Northwind",
      before: "Ran weekly releases.",
      after: "Coordinated weekly releases.",
      reason: "Uses the post's word",
      sources: ["Ran weekly releases.", "Operations coordinator, Northwind"],
      leftOut: [],
      flag: "New number: 40",
      highlights: [],
    });
  });

  test.each([
    ["s1", "Summary"],
    ["b3", "Bullet under Intranet"],
  ])("heads a rewrite of %s as %s", (targetId, heading) => {
    expect(review({ targetId }).heading).toBe(heading);
  });

  test.each([
    ["ORDER_BULLETS", "e1", ["b2"], "Order of bullets under Operations coordinator, Northwind", "Ran weekly releases."],
    ["ORDER_SKILLS", "skills", ["k2"], "Order of skills", "Ticketing"],
    ["ORDER_PROJECTS", "projects", [], "Order of projects", "Intranet"],
  ] as const)("says what %s leaves out", (kind, targetId, sourceIds, heading, dropped) => {
    const shown = review({ kind, targetId, sourceIds: [...sourceIds] });

    expect(shown.heading).toBe(heading);
    expect(shown.leftOut).toEqual([dropped]);
    // The new order is the whole change; its ids are not sources.
    expect(shown.sources).toEqual([]);
  });

  test("names no blank entry, and lists no blank line as left out", () => {
    const blank = profileSchema.parse({
      ...snapshot,
      experience: [
        {
          id: "e1",
          title: "",
          company: "",
          bullets: [
            { id: "b1", text: "Ran weekly releases." },
            { id: "b2", text: "" },
          ],
        },
      ],
    });
    const [rewrite, order] = reviewChanges(
      [
        { id: "c1", ...change({}) },
        { id: "c2", ...change({ kind: "ORDER_BULLETS", targetId: "e1" }) },
      ],
      blank,
    );

    expect(rewrite.heading).toBe("Rewritten line");
    expect(order.heading).toBe("Order of bullets");
    expect(order.leftOut).toEqual([]);
  });

  test("still shows the changes when the saved profile cannot be read", () => {
    const [shown] = reviewChanges([{ id: "c1", ...change({}) }], null);

    expect(shown).toMatchObject({ heading: "Rewritten line", sources: [], leftOut: [] });
    expect(shown.after).toBe("Coordinated weekly releases.");
  });
});

describe("the requirements a change highlights", () => {
  const requirement = (id: string, text: string) => ({
    id,
    text,
    importance: "must" as const,
    status: "met" as const,
    sourceIds: ["b1"],
  });

  test("names them in the job's order, leaving out any not saved", () => {
    const [reviewed] = reviewChanges(
      [{ id: "c1", ...change({ requirementIds: ["r2", "gone", "r1"] }) }],
      snapshot,
      [requirement("r1", "Releases"), requirement("r2", "Planning")],
    );

    expect(reviewed.highlights).toEqual(["Releases", "Planning"]);
  });

  test("names none for a version without requirements", () => {
    expect(review({ requirementIds: ["r1"] }).highlights).toEqual([]);
  });
});
