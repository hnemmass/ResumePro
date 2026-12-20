/** Where each suggested change shows on the page, with the number it has in the list. */

import type { Profile } from "@/lib/profile/schema";
import type { ProposedChange } from "./changes";

type Decision = "PENDING" | "ACCEPTED" | "REJECTED";

type Change = Pick<ProposedChange, "kind" | "targetId" | "after" | "sourceIds"> & {
  id: string;
};

export type PageMark = {
  number: number;
  changeId: string;
  /** Undecided: the page shows what would go and what would come. */
  pending: boolean;
  /** The suggested words, for an undecided rewrite; null where a line would go. */
  after: string | null;
};

/**
 * Keyed by the id of the line on the page. Only lines the page prints one by
 * one are marked: an order of skills or projects has no single line to mark.
 */
export function pageMarks(
  changes: readonly Change[],
  decisions: Readonly<Record<string, Decision>>,
  snapshot: Profile,
  /** Changes an edit of the person's own is used in place of. */
  overridden: ReadonlySet<string>,
): Map<string, PageMark> {
  const marks = new Map<string, PageMark>();
  const entries = [...snapshot.experience, ...snapshot.projects];

  changes.forEach((change, index) => {
    if (overridden.has(change.id)) return;
    const pending = (decisions[change.id] ?? "PENDING") === "PENDING";
    const mark = { number: index + 1, changeId: change.id, pending };

    // One mark a line: the first change on it, as the list reads.
    const place = (id: string, value: PageMark) => {
      if (!marks.has(id)) marks.set(id, value);
    };
    if (change.kind === "REWRITE") {
      place(change.targetId, { ...mark, after: pending ? change.after : null });
    } else if (change.kind === "ORDER_BULLETS") {
      const kept = new Set(change.sourceIds);
      const entry = entries.find(({ id }) => id === change.targetId);
      entry?.bullets
        .filter(({ id }) => !kept.has(id))
        .forEach(({ id }) => place(id, { ...mark, after: null }));
    }
  });
  return marks;
}
