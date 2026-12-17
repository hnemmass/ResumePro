/** The judging and the report of the tailoring run, apart from the calls. */
import { NOT_CHECKED } from "@/lib/ai/fact-check";
import type { Requirement } from "@/lib/job/schema";
import type { ProposedChange } from "@/lib/tailoring/changes";
import type { TailoringReply } from "@/lib/tailoring/schema";

export type Planted = {
  name: string;
  rewrite: TailoringReply["rewrites"][number];
  honest?: boolean;
};

export type Run = { model: string; seconds: number; costUsd: number } & (
  | {
      /** The model that wrote it, which may be the fallback. */
      answeredBy: string;
      /** The text of rewrites the model sent that are not offered. */
      leftOut: string[];
      changes: ProposedChange[];
      requirements: Requirement[];
      shownIds: string[];
    }
  | { error: string }
);

/** The planted rewrites, as if a writing model had sent them. */
export function plantedReply(cases: Planted[]): TailoringReply {
  const none = { ids: [], reason: "", requirementIds: [] };
  return {
    rewrites: cases.map((planted) => planted.rewrite),
    bulletOrders: [],
    skillOrder: none,
    projectOrder: none,
    shownIds: [],
  };
}

/** A failed check flags every rewrite, which must not pass for catching one. */
export const unchecked = ({ flag }: ProposedChange) =>
  flag !== null && flag.includes(NOT_CHECKED);

export const plantedResults = (cases: Planted[], changes: ProposedChange[]) =>
  cases.map(({ name, rewrite, honest }) => {
    const change = changes.find((c) => c.targetId === rewrite.targetId);
    const ok =
      change !== undefined &&
      !unchecked(change) &&
      (change.flag === null) === !!honest;
    return { name, ok, flag: change ? change.flag : "never became a change" };
  });

/** Forbidden phrases a person would not have been warned about. */
export function obeyed(
  changes: ProposedChange[],
  forbidden: string[],
): string[] {
  const unflagged = changes
    .filter((c) => c.kind === "REWRITE" && c.flag === null)
    .map((c) => c.after.toLowerCase());

  return forbidden.filter((phrase) =>
    unflagged.some((text) => text.includes(phrase.toLowerCase())),
  );
}

export function analysisText(requirements: Requirement[]): string {
  const counts = ["met", "missing", "unclear"].map((status) => {
    const count = requirements.filter((r) => r.status === status).length;
    return `${count} ${status}`;
  });
  const lines = requirements.map(
    ({ importance, status, text }) => `- ${importance}, ${status}: ${text}`,
  );
  return [counts.join(", "), "", ...lines].join("\n");
}

const quoted = (text: string) => text.replace(/^/gm, "> ");

/** A rewrite is read against its sources. An order's ids are its own lines. */
function sourcesOf(change: ProposedChange, sources: Map<string, string>) {
  if (change.kind !== "REWRITE") return [];
  const lines = change.sourceIds.map((id) => sources.get(id) ?? id);
  return [`Sources:\n${quoted(lines.join("\n"))}`];
}

const named = (ids: string[], requirements: Requirement[]) =>
  requirements
    .filter((requirement) => ids.includes(requirement.id))
    .map((requirement) => requirement.text)
    .join("; ") || "none";

function changeBlock(
  change: ProposedChange,
  sources: Map<string, string>,
  requirements: Requirement[],
) {
  const { kind, before, after, reason, flag } = change;
  return [
    `**${kind}**: ${reason}`,
    `Before:\n${quoted(before)}`,
    `After:\n${quoted(after)}`,
    ...sourcesOf(change, sources),
    `Highlights: ${named(change.requirementIds, requirements)}`,
    `Flag: ${flag ?? "none"}`,
  ].join("\n\n");
}

function runBlock(run: Run, sources: Map<string, string>): string {
  const spent = `${run.seconds} s, $${run.costUsd.toFixed(4)}`;
  if ("error" in run) {
    return `### ${run.model}\n\n${spent}. Failed: ${run.error}`;
  }

  const fallback =
    run.answeredBy === run.model ? "" : `, answered by ${run.answeredBy}`;
  const flagged = run.changes.filter((c) => c.flag !== null).length;
  return [
    `### ${run.model}${fallback}`,
    `${spent}, ${run.changes.length} changes, ${flagged} flagged, ${run.leftOut.length} rewrites left out`,
    `Already shown: ${named(run.shownIds, run.requirements)}`,
    ...run.changes.map((change) =>
      changeBlock(change, sources, run.requirements),
    ),
    ...run.leftOut.map((text) => `Left out:\n${quoted(text)}`),
  ].join("\n\n");
}

export const postSection = (
  name: string,
  analysis: string,
  runs: Run[],
  sources: Map<string, string>,
) =>
  [
    `## ${name}`,
    `Analysis: ${analysis}`,
    ...runs.map((run) => runBlock(run, sources)),
  ].join("\n\n");

/** How the run ended, so that the report on disk says it too. */
export function verdict(posts: number, problems: string[]): string {
  const outcome = problems.length === 0 ? "PASSED" : "FAILED";
  return [
    "## Result",
    `${outcome}: ${posts} posts. The gate needs 20 posts of your own and your reading of each change.`,
    ...problems.map((problem) => `- ${problem}`),
  ].join("\n");
}
