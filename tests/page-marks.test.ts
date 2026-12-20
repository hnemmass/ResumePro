import { describe, expect, test } from "vitest";
import { profileSchema } from "@/lib/profile/schema";
import { resumeContent } from "@/lib/profile/resume";
import { pageMarks } from "@/lib/tailoring/marks";

const snapshot = profileSchema.parse({
  version: 1,
  contact: { fullName: "Sam Rivera", email: "sam@example.test" },
  summary: { id: "s", text: "Coordinator." },
  experience: [
    {
      id: "j1",
      title: "Coordinator",
      company: "Northwind",
      bullets: [
        { id: "b1", text: "Ran weekly releases." },
        { id: "b2", text: "Kept the calendar." },
      ],
    },
  ],
  skills: [{ id: "k1", name: "Scheduling" }],
});

const rewrite = { id: "c1", kind: "REWRITE" as const, targetId: "b1", after: "Coordinated releases.", sourceIds: ["b1"] };
const summary = { id: "c2", kind: "REWRITE" as const, targetId: "s", after: "Release coordinator.", sourceIds: ["s"] };
const order = { id: "c3", kind: "ORDER_BULLETS" as const, targetId: "j1", after: "", sourceIds: ["b1"] };

describe("pageMarks", () => {
  test("numbers each change in list order and marks the line it touches", () => {
    const marks = pageMarks([summary, rewrite, order], {}, snapshot, new Set());
    expect(marks.get("s")).toEqual({ number: 1, changeId: "c2", pending: true, after: "Release coordinator." });
    expect(marks.get("b1")).toEqual({ number: 2, changeId: "c1", pending: true, after: "Coordinated releases." });
    // An order that drops a line strikes that line through.
    expect(marks.get("b2")).toEqual({ number: 3, changeId: "c3", pending: true, after: null });
  });

  test("keeps the number of a decided change but nothing to strike or add", () => {
    const marks = pageMarks([rewrite], { c1: "ACCEPTED" }, snapshot, new Set());
    expect(marks.get("b1")).toEqual({ number: 1, changeId: "c1", pending: false, after: null });
  });

  test("leaves out a change the person replaced with an edit of their own", () => {
    const marks = pageMarks([rewrite], {}, snapshot, new Set(["c1"]));
    expect(marks.has("b1")).toBe(false);
  });

  test("keeps the first change's mark when two touch the same line", () => {
    const drops = { ...order, sourceIds: ["b2"] };
    const marks = pageMarks([rewrite, drops], {}, snapshot, new Set());
    expect(marks.get("b1")).toMatchObject({ number: 1, changeId: "c1" });
  });

  test("marks nothing for an order of skills, which prints as one line", () => {
    const skills = { id: "c4", kind: "ORDER_SKILLS" as const, targetId: "", after: "", sourceIds: [] };
    expect(pageMarks([skills], {}, snapshot, new Set()).size).toBe(0);
  });
});

describe("resumeContent", () => {
  test("gives the summary its id, so a change can be marked on it", () => {
    const summarySection = resumeContent(snapshot).sections.find(({ title }) => title === "Summary");
    expect(summarySection?.textId).toBe("s");
  });
});
