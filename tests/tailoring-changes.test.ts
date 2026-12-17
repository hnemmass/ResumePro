import { describe, expect, test } from "vitest";
import { MAX_TEXT, profileSchema } from "@/lib/profile/schema";
import { toChanges } from "@/lib/tailoring/changes";
import type { TailoringReply } from "@/lib/tailoring/schema";

const profile = profileSchema.parse({
  version: 1,
  contact: { fullName: "Sam Rivera", email: "sam@example.test" },
  summary: { id: "s1", text: "Operations coordinator." },
  experience: [
    {
      id: "e1",
      title: "Operations coordinator",
      company: "Northwind",
      bullets: [
        { id: "b1", text: "Responsible for weekly releases." },
        { id: "b2", text: "Wrote the team handbook." },
      ],
    },
    {
      id: "e2",
      title: "Assistant",
      company: "Contoso",
      bullets: [{ id: "b3", text: "Booked travel for 40 people." }],
    },
  ],
  skills: [
    { id: "k1", name: "Ticketing" },
    { id: "k2", name: "Documentation" },
  ],
  projects: [
    { id: "p1", name: "Handbook", bullets: [{ id: "b4", text: "Drafted it." }] },
    { id: "p2", name: "Wiki", bullets: [] },
  ],
});

const empty: TailoringReply = {
  rewrites: [],
  bulletOrders: [],
  skillOrder: { ids: [], reason: "", requirementIds: [] },
  projectOrder: { ids: [], reason: "", requirementIds: [] },
  shownIds: [],
};

const rewrite = {
  targetId: "b1",
  text: "Coordinated weekly releases.",
  sourceIds: ["b1"],
  reason: "The post asks for release coordination.",
  requirementIds: [],
};

const changesFor = (reply: Partial<TailoringReply>) =>
  toChanges({ ...empty, ...reply }, profile);

describe("rewrites", () => {
  test("keeps the line's own words beside the new ones", () => {
    expect(changesFor({ rewrites: [rewrite] })).toEqual([
      {
        kind: "REWRITE",
        targetId: "b1",
        before: "Responsible for weekly releases.",
        after: "Coordinated weekly releases.",
        reason: "The post asks for release coordination.",
        sourceIds: ["b1"],
        flag: null,
        requirementIds: [],
      },
    ]);
  });

  test("rewrites the summary from any line of the profile", () => {
    const [change] = changesFor({
      rewrites: [
        {
          ...rewrite,
          targetId: "s1",
          text: "Coordinator of releases and Ticketing.",
          sourceIds: ["b1", "k1"],
        },
      ],
    });

    expect(change).toMatchObject({ sourceIds: ["s1", "b1", "k1"], flag: null });
  });

  test("flags a new number and a new tool", () => {
    const [change] = changesFor({
      rewrites: [{ ...rewrite, text: "Ran 3 releases a week in Jenkins." }],
    });

    expect(change.flag).toContain("3");
    expect(change.flag).toContain("Jenkins");
  });

  test("does not let a bullet borrow from another job", () => {
    const [change] = changesFor({
      rewrites: [
        {
          ...rewrite,
          text: "Ran releases for 40 people.",
          sourceIds: ["b1", "b3"],
        },
      ],
    });

    expect(change.sourceIds).toEqual(["b1"]);
    expect(change.flag).toContain("40");
  });

  test("lets a bullet use the other lines of its own job", () => {
    const [change] = changesFor({
      rewrites: [
        {
          ...rewrite,
          text: "Coordinated releases at Northwind.",
          sourceIds: ["e1"],
        },
      ],
    });

    expect(change).toMatchObject({ sourceIds: ["b1", "e1"], flag: null });
  });

  test("rewrites a project's bullet", () => {
    const [change] = changesFor({
      rewrites: [{ ...rewrite, targetId: "b4", text: "Drafted the Handbook." }],
    });

    expect(change).toMatchObject({ sourceIds: ["b4"], flag: null });
  });

  test("drops made-up source ids", () => {
    const [change] = changesFor({
      rewrites: [{ ...rewrite, sourceIds: ["nope"] }],
    });

    expect(change.sourceIds).toEqual(["b1"]);
  });

  test("lets the summary name the job a cited line is under", () => {
    const [change] = changesFor({
      rewrites: [
        {
          ...rewrite,
          targetId: "s1",
          text: "Operations coordinator who booked travel at Contoso.",
          sourceIds: ["b3"],
        },
      ],
    });

    expect(change.flag).toBeNull();
  });

  test.each([
    ["an unknown target", { targetId: "nope" }],
    ["a target that is not a line of writing", { targetId: "k1" }],
    ["no new text", { text: "  " }],
    ["nothing that can be seen", { text: "\u200b\u200b" }],
    ["the text unchanged", { text: "Responsible for weekly releases." }],
    ["text too long to store", { text: "a".repeat(MAX_TEXT + 1) }],
    ["no reason", { reason: " ", requirementIds: [] }],
  ])("refuses a rewrite with %s", (_case, change) => {
    expect(changesFor({ rewrites: [{ ...rewrite, ...change }] })).toEqual([]);
  });

  test("takes one rewrite of a line", () => {
    const changes = changesFor({
      rewrites: [rewrite, { ...rewrite, text: "Owned releases." }],
    });

    expect(changes.map((change) => change.after)).toEqual([rewrite.text]);
  });

  test("removes characters the database cannot store", () => {
    const [change] = changesFor({
      rewrites: [{ ...rewrite, text: "Coordinated\u0000 releases." }],
    });

    expect(change.after).toBe("Coordinated releases.");
  });
});

describe("orders", () => {
  const reason = "Puts what the post asks for first.";
  const why = { reason, requirementIds: [] };

  test("records a new bullet order without a flag", () => {
    const changes = changesFor({
      bulletOrders: [{ entryId: "e1", ids: ["b2", "b1"], ...why }],
    });

    expect(changes).toEqual([
      {
        kind: "ORDER_BULLETS",
        targetId: "e1",
        before: "Responsible for weekly releases.\nWrote the team handbook.",
        after: "Wrote the team handbook.\nResponsible for weekly releases.",
        reason,
        sourceIds: ["b2", "b1"],
        flag: null,
        requirementIds: [],
      },
    ]);
  });

  test("records a shorter skill list and a new project order", () => {
    const changes = changesFor({
      skillOrder: { ids: ["k2"], ...why },
      projectOrder: { ids: ["p2", "p1", "p2"], ...why },
    });

    expect(changes).toMatchObject([
      { kind: "ORDER_SKILLS", targetId: "skills", after: "Documentation" },
      { kind: "ORDER_PROJECTS", targetId: "projects", after: "Wiki\nHandbook" },
    ]);
    expect(changes[1].sourceIds).toEqual(["p2", "p1"]);
  });

  test.each([
    ["an unknown entry", { entryId: "nope", ids: ["b2", "b1"], ...why }],
    ["a bullet of another job", { entryId: "e1", ids: ["b3", "b1"], ...why }],
    ["an unknown bullet", { entryId: "e1", ids: ["b2", "nope"], ...why }],
    ["the order unchanged", { entryId: "e1", ids: ["b1", "b2"], ...why }],
    ["every bullet removed", { entryId: "e1", ids: [], ...why }],
    ["no reason", { entryId: "e1", ids: ["b2", "b1"], reason: "", requirementIds: [] }],
  ])("refuses an order with %s", (_case, order) => {
    expect(changesFor({ bulletOrders: [order] })).toEqual([]);
  });

  test("takes one order of a list", () => {
    const changes = changesFor({
      bulletOrders: [
        { entryId: "e1", ids: ["b2", "b1"], ...why },
        { entryId: "e1", ids: ["b2"], ...why },
      ],
    });

    expect(changes).toHaveLength(1);
  });
});

test("leaves the profile as it was", () => {
  const before = structuredClone(profile);

  changesFor({
    rewrites: [rewrite],
    bulletOrders: [{ entryId: "e1", ids: ["b2"], reason: "Shorter.", requirementIds: [] }],
    skillOrder: { ids: ["k2", "k1"], reason: "First.", requirementIds: [] },
  });

  expect(profile).toEqual(before);
});

describe("hidden text in a model's reply", () => {
  // Zero width, a bidi override, and "hi" written in invisible tag characters.
  const HIDDEN = "​‮\u{E0068}\u{E0069}";

  test("drops characters nobody can see, from the text and the reason", () => {
    const [change] = changesFor({
      rewrites: [
        {
          ...rewrite,
          text: `Coordinated weekly releases.${HIDDEN}`,
          reason: `Clearer.${HIDDEN}`,
        },
      ],
    });

    expect(change).toMatchObject({
      after: "Coordinated weekly releases.",
      reason: "Clearer.",
    });
  });

  test("keeps a rewritten bullet to one line", () => {
    const [change] = changesFor({
      rewrites: [
        { ...rewrite, text: "Coordinated releases.\n\n• Wrote\tthe handbook." },
      ],
    });

    expect(change.after).toBe("Coordinated releases. • Wrote the handbook.");
  });

  test("lets the summary keep its lines", () => {
    const [change] = changesFor({
      rewrites: [{ ...rewrite, targetId: "s1", text: "Operations.\nReleases." }],
    });

    expect(change.after).toBe("Operations.\nReleases.");
  });
});

describe("requirements a change highlights", () => {
  const requirement = (id: string, status: "met" | "missing") => ({
    id,
    text: id,
    importance: "must" as const,
    status,
    sourceIds: ["b1"],
  });
  const requirements = [
    requirement("r1", "met"),
    requirement("r2", "missing"),
    { ...requirement("r3", "met"), sourceIds: [] },
  ];
  const requirementIds = ["r1", "r1", "r2", "r3", "made-up"];
  const order = { reason: "Most relevant first.", requirementIds };

  test("keeps only known ids of requirements that can count, on every kind", () => {
    const changes = toChanges(
      {
        ...empty,
        rewrites: [{ ...rewrite, requirementIds }],
        bulletOrders: [{ ...order, entryId: "e1", ids: ["b2", "b1"] }],
        skillOrder: { ...order, ids: ["k2", "k1"] },
        projectOrder: { ...order, ids: ["p2", "p1"] },
      },
      profile,
      requirements,
    );

    expect(changes.map((change) => change.requirementIds)).toEqual(
      Array(4).fill(["r1"]),
    );
  });
});
