import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

/**
 * What a person reads never talks about AI. Only the privacy page names who
 * processes their data, Anthropic included (Hamza's decision, 2026-12-22).
 */
const ROOTS = ["app", "components", "templates"];
const ALLOWED = new Set([path.join("app", "privacy", "page.tsx")]);
const WORDING = /\bAI\b|\bA\.I\.|Anthropic|\bClaude\b|artificial intelligence/i;

function pages(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "ui" ? [] : pages(full);
    return entry.name.endsWith(".tsx") ? [full] : [];
  });
}

/** Lines a reader can see: comments and imports are left out. */
function shownLines(file: string): string[] {
  return readFileSync(file, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => !/^(\/\/|\/\*|\*|\{\/\*|import )/.test(line));
}

describe("wording on the site", () => {
  test.each(ROOTS.flatMap(pages).filter((file) => !ALLOWED.has(file)))(
    "%s doesn't mention AI",
    (file) => {
      expect(shownLines(file).filter((line) => WORDING.test(line))).toEqual([]);
    },
  );

  test("the privacy page still names who processes the data", () => {
    expect(readFileSync(path.join("app", "privacy", "page.tsx"), "utf8")).toContain("Anthropic");
  });
});
