import { describe, expect, test } from "vitest";
import { emptyProfile } from "@/lib/profile/empty";
import {
  dateChange,
  isBlank,
  joinDate,
  parseLinks,
  setSummary,
  splitDate,
} from "@/lib/profile/form";
import { profileSchema } from "@/lib/profile/schema";

describe("date fields", () => {
  test.each([
    [undefined, { year: "", month: "" }],
    ["2021", { year: "2021", month: "" }],
    ["2021-03", { year: "2021", month: "03" }],
  ])("splits %s", (value, fields) => {
    expect(splitDate(value)).toEqual(fields);
  });

  test.each([
    ["2021", "", "2021"],
    ["2021", "03", "2021-03"],
    [" 2021 ", "", "2021"],
  ])("joins year %j and month %j", (year, month, value) => {
    expect(joinDate(year, month)).toBe(value);
  });

  test.each([
    ["", ""],
    ["202", ""],
    ["20x1", ""],
    ["", "03"],
  ])("gives no date for year %j and month %j", (year, month) => {
    expect(joinDate(year, month)).toBeUndefined();
  });
});

/** Decides whether removing an entry needs to ask first. */
describe("blank entries", () => {
  test.each([
    { id: "a", name: "" },
    { id: "a", name: "", level: undefined },
    { id: "a", title: "", current: true, bullets: [] },
    { id: "a", name: "", bullets: [{ id: "b", text: "" }] },
  ])("is blank with nothing typed: %j", (entry) => {
    expect(isBlank(entry)).toBe(true);
  });

  test.each([
    { id: "a", name: "English" },
    { id: "a", school: "", start: "2019" },
    { id: "a", name: "", bullets: [{ id: "b", text: "Built it." }] },
  ])("is not blank once something is in it: %j", (entry) => {
    expect(isBlank(entry)).toBe(false);
  });
});

describe("links", () => {
  test("takes one link per line, without blank lines", () => {
    expect(parseLinks(" a.example \n\n b.example\n")).toEqual(["a.example", "b.example"]);
  });

  test("stays within what the profile accepts", () => {
    const links = parseLinks(Array.from({ length: 101 }, () => "x".repeat(2001)).join("\n"));

    expect(links).toHaveLength(100);
    expect(links[0]).toHaveLength(2000);
  });
});

describe("summary", () => {
  test("adds, then keeps the same id while editing", () => {
    const first = setSummary(emptyProfile(), "Ops", "s1");
    const second = setSummary(first, "Operations", "s2");

    expect(second.summary).toEqual({ id: "s1", text: "Operations" });
    expect(profileSchema.safeParse(second).success).toBe(true);
  });

  test("is removed when cleared, leaving the original profile alone", () => {
    const filled = setSummary(emptyProfile(), "Ops", "s1");

    const cleared = setSummary(filled, "", "s2");

    expect(cleared.summary).toBeUndefined();
    expect(filled.summary?.text).toBe("Ops");
  });
});

describe("editing a saved date", () => {
  test.each([
    ["20", "03"],
    ["", "03"],
    ["202", ""],
  ])("keeps the saved date while year %j, month %j is unfinished", (year, month) => {
    expect(dateChange(year, month)).toBeNull();
  });

  test("changes it once the year is complete", () => {
    expect(dateChange("2022", "04")).toEqual({ value: "2022-04" });
  });

  test("removes it when both fields are cleared", () => {
    expect(dateChange("", "")).toEqual({ value: undefined });
  });
});

describe("long links", () => {
  test("keeps a long address whole", () => {
    const link = `https://example.test/?ref=${"a".repeat(400)}`;

    expect(parseLinks(link)).toEqual([link]);
  });
});
