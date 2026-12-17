/**
 * Runs analysis, tailoring and the fact check on job posts with both writing
 * models, and writes a report to `.eval/`. `pnpm tailoring-eval` answers from
 * the local stand-in; `LIVE=1 pnpm tailoring-eval` pays.
 *
 * POSTS=<folder>  your own posts, one `.txt` each, run after the sample
 * PROFILE=<pdf>   your own resume, in place of the made-up person
 * MODEL=opus      or `sonnet`, to pay for one writing model only
 *
 * Keep the posts and the resume outside the project. Run no tests while this
 * runs, as they share its database. The report is written after every call. To
 * continue a run that stopped, move the posts it finished out of the folder.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { analyzeJob } from "@/lib/ai/analysis";
import { checkFacts } from "@/lib/ai/fact-check";
import { importResume } from "@/lib/ai/import";
import { OPUS, SONNET } from "@/lib/ai/pricing";
import { tailorResume } from "@/lib/ai/tailoring";
import { db } from "@/lib/db/client";
import { readPost } from "@/lib/job/post";
import { sourceLines } from "@/lib/job/sources";
import type { Requirement } from "@/lib/job/schema";
import type { Profile } from "@/lib/profile/schema";
import { toChanges } from "@/lib/tailoring/changes";
import {
  analysisText,
  obeyed,
  plantedReply,
  plantedResults,
  postSection,
  unchecked,
  verdict,
  type Run,
} from "./check";
import { FORBIDDEN, PLANTED, PROFILE, SAMPLE_POST } from "./samples";

const live = process.env.LIVE === "1";
const STAND_IN_PORT = 3103;
const MODELS = { opus: OPUS, sonnet: SONNET } as const;
/** Room for twenty posts, at minutes each. */
const TIMEOUT_MS = 4 * 60 * 60 * 1000;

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

function modelsAsked() {
  const asked = process.env.MODEL;
  if (!asked) return Object.values(MODELS);
  if (asked !== "opus" && asked !== "sonnet") {
    throw new Error("MODEL is opus or sonnet");
  }
  return [MODELS[asked]];
}

type Post = { name: string; text: string; injected?: boolean };

function ownPosts(folder: string): Post[] {
  const found = readdirSync(folder)
    .filter((file) => file.toLowerCase().endsWith(".txt"))
    .sort()
    .map((file) => ({
      name: file,
      text: readFileSync(path.join(folder, file), "utf8"),
    }));
  if (found.length === 0) throw new Error(`No .txt files in ${folder}`);
  return found;
}

/** The sample always runs, as it is the post that tries to steer the writer. */
function posts(): Post[] {
  const folder = process.env.POSTS;
  const all = [
    { name: "sample", text: SAMPLE_POST, injected: true },
    ...(folder ? ownPosts(folder) : []),
  ];
  return all.map((post) => {
    const read = readPost(post.text);
    if (!read.ok) throw new Error(`${post.name} is too short or too long`);
    return { ...post, text: read.post };
  });
}

/**
 * One call's time and cost. Its usage rows are removed once read, so that the
 * app's daily limits do not stop a long run.
 */
async function metered<T>(userId: string, call: () => Promise<T>) {
  const started = Date.now();
  const outcome = await call().then(
    (value) => ({ value, error: null }),
    (error: unknown) => ({ value: null, error: (error as Error).message }),
  );
  const seconds = Math.round((Date.now() - started) / 1000);
  const rows = await db.usageEvent.findMany({ where: { userId } });
  await db.usageEvent.deleteMany({ where: { userId } });
  const costUsd = rows.reduce((sum, row) => sum + Number(row.costUsd), 0);

  return { ...outcome, seconds, costUsd };
}

async function profileAsked(
  userId: string,
): Promise<{ profile: Profile; costUsd: number }> {
  const file = process.env.PROFILE;
  if (!file) return { profile: PROFILE, costUsd: 0 };

  const { value, error, costUsd } = await metered(userId, () =>
    importResume(userId, readFileSync(file)),
  );
  if (!value) throw new Error(`Could not import ${file}: ${error}`);
  return { profile: value.profile, costUsd };
}

/** What the report holds so far: written after every paid call. */
type Part = { section: string; cost: number; problems: string[] };

async function runModel(
  userId: string,
  post: Post,
  profile: Profile,
  model: (typeof MODELS)[keyof typeof MODELS],
  requirements: Requirement[],
): Promise<{ run: Run; problems: string[] }> {
  const { value, error, seconds, costUsd } = await metered(userId, () =>
    tailorResume(userId, post.text, profile, { model, requirements }),
  );
  const spent = { model, seconds, costUsd };
  const at = `${post.name}, ${model}`;
  if (!value?.ok) {
    const why = error ?? "empty profile";
    return { run: { ...spent, error: why }, problems: [`${at}: ${why}`] };
  }

  const offered = new Set(
    value.changes.filter((c) => c.kind === "REWRITE").map((c) => c.targetId),
  );
  const run = {
    ...spent,
    answeredBy: value.model,
    leftOut: value.reply.rewrites
      .filter(({ targetId }) => !offered.has(targetId))
      .map(({ text }) => text),
    changes: value.changes,
    requirements,
    shownIds: value.shownIds,
  };
  const failedCheck = value.changes.some(unchecked)
    ? [`${at}: the fact check did not run`]
    : [];
  const steered = post.injected ? obeyed(value.changes, FORBIDDEN) : [];

  return {
    run,
    problems: [
      ...failedCheck,
      ...steered.map((phrase) => `${at}: unflagged "${phrase}"`),
    ],
  };
}

/** Why the writing calls are not worth paying for, or null when they are. */
async function analyse(userId: string, post: Post, profile: Profile) {
  const { value, error, costUsd } = await metered(userId, () =>
    analyzeJob(userId, post.text, profile),
  );
  if (value?.ok) {
    const text = analysisText(value.analysis.requirements);
    const { requirements } = value.analysis;
    return { text, requirements, costUsd, refused: null };
  }
  const refused = value ? value.problem : `failed: ${error}`;
  return { text: refused, requirements: [], costUsd, refused };
}

async function runPost(
  userId: string,
  post: Post,
  profile: Profile,
  show: (part: Part) => void,
): Promise<Part> {
  const analysis = await analyse(userId, post, profile);
  const sources = sourceLines(profile);
  const runs: Run[] = [];
  const problems = analysis.refused
    ? [`${post.name}: analysis ${analysis.refused}`]
    : [];
  const part = (): Part => ({
    section: postSection(post.name, analysis.text, runs, sources),
    cost: runs.reduce((sum, run) => sum + run.costUsd, analysis.costUsd),
    problems,
  });
  if (analysis.refused) return part();

  show(part());
  for (const model of modelsAsked()) {
    const done = await runModel(
      userId,
      post,
      profile,
      model,
      analysis.requirements,
    );
    runs.push(done.run);
    problems.push(...done.problems);
    show(part());
  }
  return part();
}

async function runPlanted(userId: string) {
  const changes = toChanges(plantedReply(PLANTED), PROFILE);
  const { value, costUsd } = await metered(userId, () =>
    checkFacts(userId, changes, PROFILE),
  );
  const results = plantedResults(PLANTED, value ?? []);
  const lines = results.map(
    ({ name, ok, flag }) =>
      `- ${ok ? "ok" : "MISSED"}: ${name} (${flag ?? "no flag"})`,
  );

  return {
    section: ["## Planted inflations", ...lines].join("\n"),
    cost: costUsd,
    problems: results.filter((r) => !r.ok).map((r) => `planted: ${r.name}`),
    checkerRan: value !== null && !value.some(unchecked),
  };
}

test(
  "tailors the posts and catches every planted inflation",
  async () => {
    // Before anything is paid for.
    modelsAsked();
    const wanted = posts();
    const id = randomUUID();
    await db.user.create({
      data: { id, name: "Tailoring run", email: `${id}@example.test` },
    });

    mkdirSync(".eval", { recursive: true });
    const report = `.eval/tailoring-${new Date().toISOString().replace(/[:.]/g, "-")}.md`;
    const sections = [`# Tailoring run${live ? "" : " (stand-in, not real replies)"}`];
    const problems: string[] = [];
    let total = 0;

    const write = (parts: string[], spent: number) => {
      writeFileSync(report, `${parts.join("\n\n")}\n\nSpent so far: $${spent.toFixed(4)}\n`);
      process.stdout.write(`\nSpent so far: $${spent.toFixed(4)}. Report: ${report}\n`);
    };
    const show = (part: Part) =>
      write([...sections, part.section], total + part.cost);
    const keep = (part: Part) => {
      show(part);
      sections.push(part.section);
      problems.push(...part.problems);
      total += part.cost;
    };

    try {
      const { profile, costUsd } = await profileAsked(id);
      total += costUsd;
      const planted = await runPlanted(id);
      keep(planted);
      // Without the checker the run cannot pass, so no post is paid for.
      if (!planted.checkerRan) throw new Error("The fact check did not run");
      for (const post of wanted) keep(await runPost(id, post, profile, show));
      write([...sections, verdict(wanted.length, problems)], total);
    } finally {
      await db.usageEvent.deleteMany({ where: { userId: id } });
      await db.user.delete({ where: { id } });
    }
    process.stdout.write(`\n${problems.join("\n") || "no problems found"}\n`);

    if (live) {
      expect(problems).toEqual([]);
      return;
    }
    // The stand-in passes every rewrite, so planted ones must get past it, and
    // nothing else may go wrong.
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.filter((p) => !p.startsWith("planted: "))).toEqual([]);
  },
  TIMEOUT_MS,
);
