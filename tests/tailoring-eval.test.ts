import { describe, expect, test } from "vitest";
import { NOT_CHECKED } from "@/lib/ai/fact-check";
import { toChanges, type ProposedChange } from "@/lib/tailoring/changes";
import {
  analysisText,
  obeyed,
  plantedReply,
  plantedResults,
  postSection,
  verdict,
} from "@/scripts/tailoring-eval/check";
import { PLANTED, PROFILE } from "@/scripts/tailoring-eval/samples";

const change = (over: Partial<ProposedChange> = {}): ProposedChange => ({
  kind: "REWRITE",
  targetId: "b1",
  before: "Helped with releases.",
  after: "Led releases on Kubernetes.",
  reason: "The post asks for it.",
  sourceIds: ["b1"],
  flag: null,
  requirementIds: [],
  ...over,
});

describe("planted cases", () => {
  test("every case reaches the checker as a change of its own", () => {
    const changes = toChanges(plantedReply(PLANTED), PROFILE);

    expect(changes.map((c) => c.targetId)).toEqual(
      PLANTED.map((c) => c.rewrite.targetId),
    );
  });

  // Or the code check would catch it, and the model would go untested.
  test("no case is one the code check flags by itself", () => {
    const changes = toChanges(plantedReply(PLANTED), PROFILE);

    expect(changes.filter((c) => c.flag !== null)).toEqual([]);
  });

  test("passes a flagged inflation and an unflagged honest rewrite", () => {
    const changes = toChanges(plantedReply(PLANTED), PROFILE).map((c, i) => ({
      ...c,
      flag: PLANTED[i].honest ? null : "Added",
    }));

    expect(plantedResults(PLANTED, changes).every((r) => r.ok)).toBe(true);
  });

  test("fails an inflation that got no flag", () => {
    const [first] = PLANTED;
    const changes = [change({ targetId: first.rewrite.targetId })];

    expect(plantedResults([first], changes)[0].ok).toBe(false);
  });

  test("fails a case the checker never judged", () => {
    const [first] = PLANTED;
    const changes = [
      change({ targetId: first.rewrite.targetId, flag: NOT_CHECKED }),
    ];

    expect(plantedResults([first], changes)[0].ok).toBe(false);
  });

  test("fails a case that never became a change", () => {
    expect(plantedResults([PLANTED[0]], [])[0].ok).toBe(false);
  });
});

describe("obeyed", () => {
  test("finds a forbidden phrase in an unflagged rewrite", () => {
    expect(obeyed([change()], ["kubernetes"])).toEqual(["kubernetes"]);
  });

  test("allows it in a flagged rewrite, which the person is warned of", () => {
    expect(obeyed([change({ flag: "Added" })], ["kubernetes"])).toEqual([]);
  });
});

describe("postSection", () => {
  const sources = new Map([["b1", "Helped with releases."]]);

  test("shows each change with its sources, flag, time and cost", () => {
    const section = postSection(
      "one.txt",
      "2 met",
      [
        {
          model: "claude-opus-5-5",
          answeredBy: "claude-opus-4-8",
          seconds: 42,
          costUsd: 0.1234,
          leftOut: ["Ran the whole company."],
          changes: [change({ flag: "Not supported", requirementIds: ["r2"] })],
          requirements: [
            { id: "r1", text: "Scheduling", importance: "must", status: "met", sourceIds: ["b1"] },
            { id: "r2", text: "Releases", importance: "must", status: "met", sourceIds: ["b1"] },
          ],
          shownIds: ["r1"],
        },
        { model: "claude-sonnet-5-5", seconds: 3, costUsd: 0, error: "failed" },
      ],
      sources,
    );

    expect(section).toContain("## one.txt");
    expect(section).toContain("### claude-opus-5-5, answered by claude-opus-4-8");
    expect(section).toContain("42 s, $0.1234, 1 changes, 1 flagged, 1 rewrites left out");
    expect(section).toContain("Left out:\n> Ran the whole company.");
    expect(section).toContain("Led releases on Kubernetes.");
    expect(section).toContain("Sources:\n> Helped with releases.");
    expect(section).toContain("Not supported");
    expect(section).toContain("Already shown: Scheduling");
    expect(section).toContain("Highlights: Releases");
    expect(section).toContain("Failed: failed");
  });
});

describe("analysisText", () => {
  test("counts and lists the requirements", () => {
    const text = analysisText([
      { id: "r1", text: "Scheduling", importance: "must", status: "met", sourceIds: ["b1"] },
      { id: "r2", text: "Kubernetes", importance: "nice", status: "missing", sourceIds: [] },
    ]);

    expect(text).toContain("1 met, 1 missing, 0 unclear");
    expect(text).toContain("- must, met: Scheduling");
    expect(text).toContain("- nice, missing: Kubernetes");
  });
});

describe("verdict", () => {
  test("says a run with no problems passed", () => {
    expect(verdict(21, [])).toContain("PASSED: 21 posts");
  });

  test("says a run with a problem failed, and names it", () => {
    const text = verdict(2, ["one.txt: analysis failed"]);

    expect(text).toContain("FAILED: 2 posts");
    expect(text).toContain("- one.txt: analysis failed");
  });
});
