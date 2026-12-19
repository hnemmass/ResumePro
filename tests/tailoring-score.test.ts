import { describe, expect, test, vi } from "vitest";
import type { Requirement } from "@/lib/job/schema";
import { log } from "@/lib/log";
import { profileSchema } from "@/lib/profile/schema";
import { NO_EDITS, type Edits } from "@/lib/tailoring/edits";
import { savedRequirements, shownScore, type ScoredChange } from "@/lib/tailoring/score";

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
});

const need = (
  id: string,
  sourceIds: string[],
  importance: Requirement["importance"] = "must",
  status: Requirement["status"] = "met",
): Requirement => ({ id, text: id, importance, status, sourceIds });

const rewrite = (
  targetId: string,
  after: string,
  requirementIds: string[],
  over: Partial<ScoredChange> = {},
): ScoredChange => ({
  kind: "REWRITE",
  targetId,
  after,
  sourceIds: [targetId],
  decision: "ACCEPTED",
  flag: null,
  requirementIds,
  ...over,
});

const order = (
  kind: Exclude<ScoredChange["kind"], "REWRITE">,
  targetId: string,
  sourceIds: string[],
  requirementIds: string[] = [],
): ScoredChange => ({
  kind,
  targetId,
  after: "",
  sourceIds,
  decision: "ACCEPTED",
  flag: null,
  requirementIds,
});

const score = (
  requirements: Requirement[],
  {
    shownIds = [],
    changes = [],
    edits = NO_EDITS,
  }: { shownIds?: string[]; changes?: ScoredChange[]; edits?: Edits } = {},
) => shownScore({ requirements, shownIds, snapshot, changes, edits });

const edited = (over: Partial<Edits>): Edits => ({ ...NO_EDITS, ...over });

describe("shownScore", () => {
  const releases = need("releases", ["b1"]);
  const clearer = rewrite("b1", "Coordinated weekly releases.", ["releases"]);

  test("gives no figure for a post that asks for nothing", () => {
    expect(score([])).toBeNull();
  });

  test("counts what the untailored resume already shows", () => {
    expect(score([releases], { shownIds: ["releases"] })).toBe(100);
  });

  test("counts a must-have twice a nice-to-have, rounded down", () => {
    const calendar = need("calendar", ["b2"], "nice");

    expect(score([releases, calendar], { shownIds: ["releases"] })).toBe(66);
    expect(score([releases, calendar], { shownIds: ["calendar"] })).toBe(33);
  });

  test("rises when a change that makes a requirement clearer is accepted", () => {
    expect(score([releases], { changes: [clearer] })).toBe(100);
  });

  test.each(["PENDING", "REJECTED"] as const)(
    "does not count a %s change",
    (decision) => {
      const changes = [{ ...clearer, decision }];

      expect(score([releases], { changes })).toBe(0);
    },
  );

  test("does not count an accepted change that is flagged", () => {
    const changes = [{ ...clearer, flag: "40% is not in your profile" }];

    expect(score([releases], { changes })).toBe(0);
  });

  test("never counts a requirement the analysis marked missing", () => {
    const missing = need("releases", ["b1"], "must", "missing");

    expect(
      score([missing], { shownIds: ["releases"], changes: [clearer] }),
    ).toBe(0);
  });

  test("ignores ids of requirements it was not given", () => {
    const changes = [rewrite("b1", "Coordinated releases.", ["made-up"])];

    expect(score([releases], { shownIds: ["other"], changes })).toBe(0);
  });

  test("does not count a requirement with no source line", () => {
    const unproven = need("releases", [], "must", "unclear");

    expect(score([unproven], { shownIds: ["releases"] })).toBe(0);
  });

  test("does not count a source that is not in the snapshot", () => {
    const stale = need("releases", ["gone"]);

    expect(score([stale], { shownIds: ["releases"] })).toBe(0);
  });

  test("falls when an accepted change leaves the source line out", () => {
    const changes = [order("ORDER_BULLETS", "e1", ["b2"])];

    expect(score([releases], { shownIds: ["releases"], changes })).toBe(0);
  });

  test("counts while one of several source lines is left", () => {
    const both = need("releases", ["b1", "b2"]);
    const changes = [order("ORDER_BULLETS", "e1", ["b2"])];

    expect(score([both], { shownIds: ["releases"], changes })).toBe(100);
  });

  test("counts a job title or a skill as a source line", () => {
    const requirements = [need("ops", ["e1"]), need("tickets", ["k1"])];

    expect(score(requirements, { shownIds: ["ops", "tickets"] })).toBe(100);
  });

  test("rises when an accepted new order makes a requirement clearer", () => {
    const changes = [order("ORDER_SKILLS", "skills", ["k2", "k1"], ["rota"])];

    expect(score([need("rota", ["k2"])], { changes })).toBe(100);
  });

  test("does not count an order the person replaced with their own", () => {
    const changes = [order("ORDER_SKILLS", "skills", ["k2", "k1"], ["rota"])];
    const edits = edited({ order: { skills: ["k1", "k2"] } });

    expect(score([need("rota", ["k2"])], { changes, edits })).toBe(0);
  });

  test("does not count an order whose placed line the person removed", () => {
    const changes = [order("ORDER_SKILLS", "skills", ["k2", "k1"], ["rota"])];
    const edits = edited({ removed: ["k2"] });

    expect(score([need("rota", ["k2", "b1"])], { changes, edits })).toBe(0);
  });

  test("does not count an order of bullets under a removed job", () => {
    const changes = [order("ORDER_BULLETS", "e1", ["b2", "b1"], ["skill"])];
    const edits = edited({ removed: ["e1"] });

    expect(score([need("skill", ["k1"])], { changes, edits })).toBe(0);
  });

  test("counts an order again once the person puts it back", () => {
    const changes = [order("ORDER_SKILLS", "skills", ["k2", "k1"], ["rota"])];
    const edits = edited({ order: { skills: ["k2", "k1"] } });

    expect(score([need("rota", ["k2"])], { changes, edits })).toBe(100);
  });

  test.each([
    [
      "an added item",
      edited({
        removed: ["e1"],
        added: { skills: [{ id: "b1", name: "Ran weekly releases." }] },
      }),
    ],
    [
      "the summary",
      edited({
        removed: ["e1"],
        summary: { id: "b1", text: "Ran weekly releases." },
      }),
    ],
  ])("does not count a removed line brought back as %s", (_, edits) => {
    expect(score([releases], { shownIds: ["releases"], edits })).toBe(0);
  });

  test("falls when the person removes the source line", () => {
    const edits = edited({ removed: ["b1"] });

    expect(score([releases], { shownIds: ["releases"], edits })).toBe(0);
  });

  test("falls when the person rewrites the source line", () => {
    const edits = edited({ fields: { b1: { text: "Did other things." } } });

    expect(score([releases], { shownIds: ["releases"], edits })).toBe(0);
    expect(score([releases], { changes: [clearer], edits })).toBe(0);
  });

  test("falls when the person rewrites or clears the summary it rests on", () => {
    const planning = need("planning", ["s1"]);

    for (const text of ["Something else.", ""]) {
      const edits = edited({ summary: { id: "s1", text } });

      expect(score([planning], { shownIds: ["planning"], edits })).toBe(0);
    }
  });

  test("does not rise through an edit, even one that states the requirement", () => {
    const edits = edited({ fields: { b2: { text: "Ran weekly releases." } } });

    expect(score([releases], { edits })).toBe(0);
  });

  test("does not count a change whose own line the person rewrote", () => {
    const both = need("releases", ["b1", "b2"]);
    const edits = edited({ fields: { b1: { text: "My own words." } } });

    expect(score([both], { changes: [clearer], edits })).toBe(0);
  });

  test("does not count a rewrite of a line that is left out", () => {
    const both = need("releases", ["b1", "b2"]);
    const changes = [clearer, order("ORDER_BULLETS", "e1", ["b2"])];

    expect(score([both], { changes })).toBe(0);
  });

  test("changes none of its inputs", () => {
    const before = structuredClone(snapshot);
    score([releases], {
      changes: [clearer],
      edits: edited({ removed: ["b2"] }),
    });

    expect(snapshot).toEqual(before);
  });
});

describe("the requirements saved with a version", () => {
  const requirement = {
    id: "r1",
    text: "Releases",
    importance: "must",
    status: "met",
    sourceIds: ["b1"],
  };

  test("are read back", () => {
    expect(savedRequirements([requirement], "v1")).toEqual([requirement]);
  });

  test("are null for a version from before scores", () => {
    expect(savedRequirements(null, "v1")).toBeNull();
  });

  test("are none when what is stored cannot be read", () => {
    expect(savedRequirements([{ id: "r1" }], "v1")).toEqual([]);
  });

  test("are logged with the version when they cannot be read", () => {
    const warn = vi.spyOn(log, "warn").mockImplementation(() => {});

    savedRequirements([{ id: "r1" }], "v1");

    expect(warn).toHaveBeenCalledWith("tailoring.requirements_unreadable", { versionId: "v1" });
    warn.mockRestore();
  });
});
