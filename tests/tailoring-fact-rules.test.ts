import { describe, expect, test } from "vitest";
import { factFlag } from "@/lib/tailoring/fact-rules";

const sources = [
  "Responsible for weekly releases, team of 4.",
  "Moved 1,200 tickets to Jira and cut the backlog by 30 percent.",
];

describe("factFlag: numbers", () => {
  test.each([
    ["Ran weekly releases for a 4-person team."],
    ["Ran releases for a team of four."],
    ["Moved 1200 tickets and cut the backlog by 30%."],
  ])("passes a number the sources state: %s", (rewrite) => {
    expect(factFlag(rewrite, sources)).toBeNull();
  });

  test.each([
    ["Ran releases for a team of 12.", "12"],
    ["Ran releases for a team of twelve.", "12"],
    ["Cut the backlog by 40%.", "40%"],
    ["Ran releases 4% faster.", "4%"],
    ["Moved 1,200+ tickets.", "1200+"],
    ["Saved $30 each week.", "$30"],
    ["Doubled weekly releases.", "doubled"],
  ])("flags a number they do not: %s", (rewrite, added) => {
    expect(factFlag(rewrite, sources)).toContain(added);
  });
});

describe("factFlag: names and tools", () => {
  test.each([
    ["Migrated the tickets to Jira."],
    ["Coordinated weekly releases."],
    ["Led with care. Kept the team releasing."],
  ])("passes words that add no name: %s", (rewrite) => {
    expect(factFlag(rewrite, sources)).toBeNull();
  });

  test.each([
    ["Automated releases with Kubernetes.", "Kubernetes"],
    ["Kubernetes releases, every week.", "Kubernetes"],
    ["Built release tooling in C++.", "C++"],
    ["Wrote release scripts in node.js.", "node.js"],
    ["Ran releases on k8s.", "k8s"],
    ["Ran releases on AWS.", "AWS"],
    ["Ran releases for the ASP.NET team.", "ASP.NET"],
    ["Analysed releases in R.", "R"],
  ])("flags a name the sources do not have: %s", (rewrite, added) => {
    expect(factFlag(rewrite, sources)).toContain(added);
  });

  test("matches names whatever their case, plural or possessive", () => {
    const flag = factFlag("Kept JIRA's APIs current.", ["Looked after the Jira API."]);

    expect(flag).toBeNull();
  });

  test("lists each added item once", () => {
    const flag = factFlag("Used Docker, then more Docker.", sources);

    expect(flag).toBe("Not in its source lines: Docker");
  });
});

describe("factFlag: what a rewrite could slip past", () => {
  test.each([
    ["Built weekly releases in Go.", "Helped the team go live.", "Go"],
    ["Built release reports in Excel.", "Helped people excel at releases.", "Excel"],
    ["Built apps in React.", "Quick to react to releases.", "React"],
    ["Spring services for releases.", "Ran releases.", "Spring"],
    ["Red team releases.", "Ran releases.", "Red"],
    ["Releases: Boeing, weekly.", "Ran weekly releases.", "Boeing"],
    ["Ran releases for 4 years.", "Ran releases for a team of 4.", "4y"],
    ["Ran releases for 6 months.", "Ran 6 releases.", "6mo"],
    ["Grew releases threefold.", "Ran releases.", "threefold"],
    ["Cut release time by a third.", "Cut release time.", "third"],
    ["Achieved double-digit growth.", "Achieved growth.", "double"],
    ["Ran releases for a team of ４０.", "Ran releases for a team of 4.", "40"],
    ["Ran releases for a team of ٤٠.", "Ran releases for a team of 4.", "٤٠"],
    ["Served five million users.", "Served a million rows to 5 users.", "5000000"],
    ["Led a team of twenty four.", "Led 20 releases, team of 4.", "24"],
  ])("flags: %s", (rewrite, source, added) => {
    expect(factFlag(rewrite, [source])).toContain(added);
  });

  test.each([
    ["Manages weekly releases."],
    ["Lead weekly releases."],
    ["Coordinate weekly releases."],
    ["Successfully coordinated weekly releases."],
    ["Co-ordinated weekly releases."],
    ["Cross-team releases, weekly."],
    ["Undertook weekly releases."],
  ])("passes an honest rewording: %s", (rewrite) => {
    expect(factFlag(rewrite, sources)).toBeNull();
  });

  test.each([
    ["Cut it by 30%.", "Cut it by 30 per cent."],
    ["Ran 25 releases.", "Ran twenty-five releases."],
    ["Ran twenty-five releases.", "Ran 25 releases."],
    ["Served five million users.", "Served 5M users."],
    ["Served 10,000 users.", "Served 10k users."],
    ["Coordinated releases for 5 years.", "Five years of releases."],
  ])("passes the same figure written another way: %s", (rewrite, source) => {
    expect(factFlag(rewrite, [source])).toBeNull();
  });

  test("stays quick on text padded with blank lines", () => {
    const padded = "\n".repeat(2500) + "Led ".repeat(600);
    const started = performance.now();

    factFlag(padded, sources);

    expect(performance.now() - started).toBeLessThan(1000);
  });
});
