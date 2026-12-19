import { describe, expect, test } from "vitest";
import { getDocumentProxy } from "unpdf";
import { resumeContent } from "@/lib/profile/resume";
import { profileSchema } from "@/lib/profile/schema";
import { renderClassic } from "@/templates/classic";

const profileOf = (over: object) =>
  profileSchema.parse({ version: 1, contact: { fullName: "", email: "" }, ...over });

/** Each page's lines of text, top to bottom, as a reader would take them. */
async function pagesOf(profile: ReturnType<typeof profileOf>): Promise<string[][]> {
  const pdf = await getDocumentProxy(
    new Uint8Array(await renderClassic(resumeContent(profile))),
  );
  const pages: string[][] = [];
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const { items } = await (await pdf.getPage(number)).getTextContent();
    const lines = new Map<number, string>();
    for (const item of items) {
      if (!("str" in item)) continue;
      const y = Math.round(item.transform[5]);
      lines.set(y, (lines.get(y) ?? "") + item.str);
    }
    pages.push(
      [...lines.entries()]
        .sort(([a], [b]) => b - a)
        .map(([, text]) => text.trim())
        .filter(Boolean),
    );
  }
  return pages;
}

const joined = (pages: string[][]) => pages.flat().join(" ");

describe("words", () => {
  test("accented names are never split, even where lines wrap", async () => {
    const names = "Małgorzata Wiśniewska of Gdańsk, Dvořák and Nguyễn. ".repeat(30).trim();

    const text = joined(await pagesOf(profileOf({ summary: { id: "s", text: names } })));

    expect(text).not.toContain("\u0000");
    expect(text.replace(/\s+/g, " ")).toContain(names);
  });

  test("a long link gains no hyphen it does not have", async () => {
    const link = "linkedin.com/in/alexandra-catherine-montgomery-fitzgerald-operations-team-4b1a2c";

    const text = joined(
      await pagesOf(
        profileOf({ contact: { fullName: "Alex", email: "alex@example.test", links: [link] } }),
      ),
    );

    expect(text).toContain(link);
  });
});

/** Text that ends the first page somewhere new for each count of lines. */
const pushed = (lines: number) =>
  profileOf({
    summary: { id: "s", text: Array.from({ length: lines }, () => "Filler.").join("\n") },
    experience: ["First", "Second"].map((title, job) => ({
      id: `e${job}`,
      title: `${title} coordinator`,
      company: "Northwind",
      start: "2020-04",
      current: true,
      bullets: [0, 1, 2].map((n) => ({
        id: `b${job}${n}`,
        text: `Opens ${"and keeps the weekly release plan honest ".repeat(4)}closes.`,
      })),
    })),
  });

const HEADS = /^(EXPERIENCE|SUMMARY|.* coordinator, Northwind|Apr 2020 .*)$/;

describe("page breaks", () => {
  test("never strand a heading, or part a bullet from its mark", async () => {
    for (let lines = 24; lines <= 44; lines += 1) {
      const pages = await pagesOf(pushed(lines));
      for (const page of pages) {
        expect(page.at(-1), `${lines} lines`).not.toMatch(HEADS);
        // Every bullet starts on the line its mark is on.
        for (const line of page) {
          if (line.includes("•") || line.includes("Opens")) {
            expect(line, `${lines} lines`).toMatch(/•.*Opens/);
          }
        }
      }
    }
  }, 120_000);
});
