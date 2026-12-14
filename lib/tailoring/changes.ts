/**
 * Turns a model's reply into changes a person can accept one by one. Whatever
 * does not point at the profile is left out. The profile is only read.
 */

import { sourceLines } from "@/lib/job/sources";
import { MAX_TEXT, type Profile } from "@/lib/profile/schema";
import { factFlag } from "./fact-rules";
import type { TailoringReply } from "./schema";

const MAX_REASON = 500;

export type ProposedChange = {
  kind: "REWRITE" | "ORDER_BULLETS" | "ORDER_SKILLS" | "ORDER_PROJECTS";
  /** The line rewritten, or the list reordered: an entry's id, "skills" or "projects". */
  targetId: string;
  before: string;
  after: string;
  reason: string;
  /** For an order, the ids of the list in their new order. */
  sourceIds: string[];
  flag: string | null;
};

type Line = {
  text: string;
  /** Lines a rewrite may draw on. Null for the summary, which may use any. */
  allowed: Set<string> | null;
  /** The job or project the line is under. Its words are no addition. */
  headingId?: string;
};

type Item = { id: string; label: string };

/** Controls, and characters with nothing to see, which could hide words. */
const UNSEEN = /(?!\n)[\p{Cc}\p{Default_Ignorable_Code_Point}]/gu;

/**
 * A model's words as they will be read: nothing hidden, and storable, as
 * Postgres rejects null bytes and half characters. On one line unless
 * `keepLines`, so that a bullet cannot pose as several.
 */
export const visibleText = (value: string, keepLines = false) =>
  value
    .replace(keepLines ? /[^\S\n]+/g : /\s+/g, " ")
    .replace(UNSEEN, "")
    .toWellFormed()
    .trim();

const cleanReason = (value: string) =>
  visibleText(value).slice(0, MAX_REASON).toWellFormed();

const entries = (profile: Profile) => [
  ...profile.experience,
  ...profile.projects,
];

/** The summary and every bullet: the only text that may be rewritten. */
function writtenLines(profile: Profile): Map<string, Line> {
  const { summary } = profile;

  return new Map<string, Line>([
    ...(summary
      ? [[summary.id, { text: summary.text, allowed: null }] as const]
      : []),
    ...entries(profile).flatMap((entry) => {
      // A bullet may not borrow from another job: that moves a claim.
      const allowed = new Set([entry.id, ...entry.bullets.map((b) => b.id)]);
      return entry.bullets.map(
        (b) =>
          [b.id, { text: b.text, allowed, headingId: entry.id }] as const,
      );
    }),
  ]);
}

function rewriteChange(
  rewrite: TailoringReply["rewrites"][number],
  lines: Map<string, Line>,
  sources: Map<string, string>,
): ProposedChange[] {
  const { targetId } = rewrite;
  const line = lines.get(targetId);
  // Only the summary, which may use any line, has paragraphs.
  const after = visibleText(rewrite.text, line?.allowed === null);
  const reason = cleanReason(rewrite.reason);
  // Text of blanks alone would empty the line without saying so.
  if (!line || !reason || !/[\p{L}\p{N}]/u.test(after)) return [];
  if (after === line.text.trim() || after.length > MAX_TEXT) return [];

  const cited = rewrite.sourceIds.filter(
    (id) => sources.has(id) && (line.allowed?.has(id) ?? true),
  );
  const sourceIds = [...new Set([targetId, ...cited])];
  // The job a cited line is under may be named too.
  const checked = sourceIds.flatMap((id) => [id, lines.get(id)?.headingId]);
  const flag = factFlag(
    after,
    checked.map((id) => sources.get(id ?? "") ?? ""),
  );

  return [
    {
      kind: "REWRITE",
      targetId,
      before: line.text,
      after,
      reason,
      sourceIds,
      flag,
    },
  ];
}

/** A new order, or a shorter list, of ids the list already has. */
function orderChange(
  kind: ProposedChange["kind"],
  targetId: string,
  items: Item[],
  order: { ids: string[]; reason: string },
): ProposedChange[] {
  const labels = new Map(items.map((item) => [item.id, item.label]));
  const ids = [...new Set(order.ids)];
  const reason = cleanReason(order.reason);
  const unchanged =
    ids.length === items.length && ids.every((id, i) => id === items[i].id);
  // One unknown id refuses the order: it would otherwise drop an item unseen.
  if (!reason || ids.length === 0 || unchanged) return [];
  if (!ids.every((id) => labels.has(id))) return [];

  return [
    {
      kind,
      targetId,
      before: items.map((item) => item.label).join("\n"),
      after: ids.map((id) => labels.get(id)).join("\n"),
      reason,
      sourceIds: ids,
      flag: null,
    },
  ];
}

/** The first change to each target. */
const onePerTarget = (changes: ProposedChange[]) =>
  changes.filter(
    (change, index) =>
      changes.findIndex((c) => c.targetId === change.targetId) === index,
  );

export function toChanges(
  reply: TailoringReply,
  profile: Profile,
): ProposedChange[] {
  const lines = writtenLines(profile);
  const sources = sourceLines(profile);
  const byId = new Map(entries(profile).map((entry) => [entry.id, entry]));

  const rewrites = reply.rewrites.flatMap((rewrite) =>
    rewriteChange(rewrite, lines, sources),
  );
  const bulletOrders = reply.bulletOrders.flatMap((order) => {
    const bullets = byId.get(order.entryId)?.bullets ?? [];
    const items = bullets.map((b) => ({ id: b.id, label: b.text }));
    return orderChange("ORDER_BULLETS", order.entryId, items, order);
  });

  return [
    ...onePerTarget(rewrites),
    ...onePerTarget(bulletOrders),
    ...orderChange(
      "ORDER_SKILLS",
      "skills",
      profile.skills.map((s) => ({ id: s.id, label: s.name })),
      reply.skillOrder,
    ),
    ...orderChange(
      "ORDER_PROJECTS",
      "projects",
      profile.projects.map((p) => ({ id: p.id, label: p.name })),
      reply.projectOrder,
    ),
  ];
}
