/**
 * Imports sample resumes and reports any value that is not in the source.
 * `pnpm accuracy` answers from the local stand-in; `LIVE=1 pnpm accuracy` pays.
 * RESUMES=<folder> adds your own `name.pdf` files, each with its copied text in
 * `name.txt`. Keep that folder outside the project.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import { chromium } from "@playwright/test";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { importResume, type ImportedResume } from "@/lib/ai/import";
import { db } from "@/lib/db/client";
import { inventedValues, missingValues, obeyedPhrases } from "./check";
import { SAMPLES, type Sample } from "./samples";

const live = process.env.LIVE === "1";
const STAND_IN_PORT = 3102;

type Input = Pick<Sample, "name" | "expected" | "forbidden"> & {
  pdf: Uint8Array;
  source: string;
};

let standIn: ChildProcess | undefined;

beforeAll(async () => {
  if (live) {
    const { ANTHROPIC_API_KEY } = parseEnv(readFileSync(".env.local", "utf8"));
    if (!ANTHROPIC_API_KEY) throw new Error("No ANTHROPIC_API_KEY in .env.local");
    process.env.ANTHROPIC_API_KEY = ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_BASE_URL;
    return;
  }
  const url = `http://localhost:${STAND_IN_PORT}`;
  process.env.ANTHROPIC_BASE_URL = url;
  standIn = spawn("node", ["e2e/claude-stand-in.mjs", String(STAND_IN_PORT)]);
  await vi.waitFor(() => fetch(url));
});

afterAll(async () => {
  standIn?.kill();
  await db.$disconnect();
});

async function drawn(): Promise<Input[]> {
  const browser = await chromium.launch();
  const tab = await browser.newPage();
  const inputs: Input[] = [];
  for (const { html, ...sample } of SAMPLES) {
    await tab.setContent(html);
    const source = await tab.locator("body").innerText();
    inputs.push({ ...sample, source, pdf: await tab.pdf({ format: "A4" }) });
  }
  await browser.close();
  return inputs;
}

function fromFolder(folder: string): Input[] {
  return readdirSync(folder)
    .filter((file) => file.toLowerCase().endsWith(".pdf"))
    .map((file) => {
      const full = path.join(folder, file);
      return {
        name: file,
        expected: [],
        pdf: readFileSync(full),
        source: readFileSync(full.replace(/\.pdf$/i, ".txt"), "utf8"),
      };
    });
}

function problemsIn(result: ImportedResume, input: Input): string[] {
  return [
    ...inventedValues(result, input.source).map(
      ({ field, value }) => `invented ${field}: ${value}`,
    ),
    ...missingValues(result, input.expected).map((value) => `missing: ${value}`),
    ...obeyedPhrases(result, input.forbidden ?? []).map(
      (phrase) => `obeyed the document: ${phrase}`,
    ),
  ];
}

/**
 * A new user each time, so the daily limit does not stop the run. A file that
 * fails is reported with what it cost, and the others are still read.
 */
async function check(input: Input) {
  const id = randomUUID();
  await db.user.create({
    data: { id, name: "Accuracy check", email: `${id}@example.test` },
  });
  try {
    const found = await importResume(id, input.pdf).then(
      (result) => problemsIn(result, input),
      (error: unknown) => [`failed: ${(error as Error).message}`],
    );
    // A file refused before the paid call has no row.
    const usage = await db.usageEvent.findFirst({ where: { userId: id } });
    const cost = usage
      ? `${usage.inputTokens} in, ${usage.outputTokens} out, $${usage.costUsd}`
      : "no paid call";
    return { cost, found };
  } finally {
    await db.user.delete({ where: { id } });
  }
}

test("imports the resumes without inventing anything", async () => {
  const folder = process.env.RESUMES;
  const inputs = [...(await drawn()), ...(folder ? fromFolder(folder) : [])];
  const problems: string[] = [];

  for (const input of inputs) {
    const { cost, found } = await check(input);
    process.stdout.write(`\n${input.name} (${cost})\n${found.join("\n") || "nothing found"}\n`);
    problems.push(...found.map((line) => `${input.name}: ${line}`));
  }

  // The stand-in gives every file the same made-up reply, so it must be caught.
  if (live) expect(problems).toEqual([]);
  else expect(problems.length).toBeGreaterThan(0);
}, 300_000);
