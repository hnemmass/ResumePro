import { describe, expect, test } from "vitest";
import { jobName, MAX_POST, MIN_POST, readPost } from "@/lib/job/post";

const ofLength = (length: number) => "a".repeat(length);

describe("readPost", () => {
  test.each([MIN_POST, MAX_POST])("accepts a post of %i characters", (length) => {
    const result = readPost(ofLength(length));

    expect(result).toEqual({ ok: true, post: ofLength(length) });
  });

  test("refuses a post one character too short", () => {
    const result = readPost(ofLength(MIN_POST - 1));

    expect(result).toEqual({ ok: false, problem: "too_short" });
  });

  test("refuses a post one character too long", () => {
    const result = readPost(ofLength(MAX_POST + 1));

    expect(result).toEqual({ ok: false, problem: "too_long" });
  });

  test("does not count space around the post", () => {
    const result = readPost(`${" ".repeat(MIN_POST)}short`);

    expect(result).toEqual({ ok: false, problem: "too_short" });
  });

  test("drops characters the database cannot store", () => {
    const result = readPost(`${ofLength(MIN_POST)}\u0000\ud83d`);

    expect(result).toEqual({ ok: true, post: `${ofLength(MIN_POST)}�` });
  });

  test("gives every line ending the same form, so one post counts once", () => {
    const result = readPost(`${ofLength(MIN_POST)}\r\nb\rc`);

    expect(result).toEqual({ ok: true, post: `${ofLength(MIN_POST)}\nb\nc` });
  });
});

describe("jobName", () => {
  test.each([
    [{ title: "Planner", company: "Contoso" }, "Planner, Contoso"],
    [{ title: "", company: "Contoso" }, "Contoso"],
    [{ title: "", company: "" }, "Untitled job"],
  ])("names %o", (job, name) => {
    expect(jobName(job)).toBe(name);
  });
});
