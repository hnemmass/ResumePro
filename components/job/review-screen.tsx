"use client";

import Link from "next/link";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  acceptAllAction,
  decideChangeAction,
  type SaveOutcome,
} from "@/app/jobs/[id]/review/actions";
import { PreviewSplit } from "@/components/preview-split";
import { SaveProblem } from "@/components/save-problem";
import { Button, buttonVariants } from "@/components/ui/button";
import { useHydrated } from "@/components/use-hydrated";
import { setCloseWarning } from "@/lib/profile/close-warning";
import type { Profile } from "@/lib/profile/schema";
import { applyChanges, type Decided } from "@/lib/tailoring/apply";
import { editWarnings, keptByEdits, overrides, type Edits } from "@/lib/tailoring/edits";
import type { Requirement } from "@/lib/job/schema";
import type { ReviewedChange } from "@/lib/tailoring/review";
import { shownScore, type ScoredChange } from "@/lib/tailoring/score";
import { ChangeList } from "./change-list";
import { EditResume } from "./edit-resume";
import { ShownScore } from "./shown-score";
import { useResumeEdits } from "./use-resume-edits";

export type Decision = Decided["decision"];

type Props = {
  jobId: string;
  jobName: string;
  resumeId: string;
  ownerId: string;
  /** Contact details are the profile's current ones, not the snapshot's. */
  contact: Profile["contact"];
  snapshot: Profile;
  edits: Edits;
  editsVersion: string | null;
  changes: (ScoredChange & { id: string })[];
  /** Null for a version tailored before scores. */
  requirements: Requirement[] | null;
  shownIds: string[];
  reviewed: ReviewedChange[];
};

const UNREACHED = "We couldn't reach the server. Try again.";

/** What the next save and the close warning need at once, between renders. */
type Book = {
  queue: Promise<void>;
  /** The newest save of each change, so that an older answer is ignored. */
  latest: Map<string, number>;
  failed: Set<string>;
  saves: number;
  pending: number;
  started: boolean;
};

const newBook = (): Book => ({
  queue: Promise.resolve(),
  latest: new Map(),
  failed: new Set(),
  saves: 0,
  pending: 0,
  started: false,
});

const decisionsOf = (changes: Props["changes"]): Record<string, Decision> =>
  Object.fromEntries(changes.map(({ id, decision }) => [id, decision]));

const without = <T,>(record: Record<string, T>, ids: string[]) =>
  Object.fromEntries(Object.entries(record).filter(([id]) => !ids.includes(id)));

export function ReviewScreen({
  jobId,
  jobName,
  resumeId,
  ownerId,
  contact,
  snapshot,
  edits: savedEdits,
  editsVersion,
  changes,
  reviewed,
  requirements,
  shownIds,
}: Props) {
  const hydrated = useHydrated();
  const [decisions, setDecisions] = useState(() => decisionsOf(changes));
  /** Changes whose choice on screen is not saved, with why. */
  const [errors, setErrors] = useState<Record<string, string>>({});
  /** How many saves of each change are on their way. */
  const [busy, setBusy] = useState<Record<string, number>>({});
  const book = useRef<Book>(null);
  book.current ??= newBook();
  const status = useRef<HTMLParagraphElement>(null);
  const saving = Object.values(busy).some(Boolean);
  const failures = Object.keys(errors);
  const unsaved = saving || failures.length > 0;

  // Newer choices from the server, say from another tab, replace all but
  // those still being saved here.
  const [seen, setSeen] = useState(changes);
  if (seen !== changes) {
    setSeen(changes);
    setDecisions((current) => ({
      ...decisionsOf(changes),
      ...Object.fromEntries(
        Object.entries(current).filter(([id]) => busy[id] || errors[id]),
      ),
    }));
  }

  const warningKey = `${ownerId}:review:${jobId}`;
  // A version this one replaced can no longer be saved.
  useEffect(() => {
    if (!book.current || book.current.started) return;
    book.current.started = true;
    setCloseWarning(warningKey, false);
  }, [warningKey]);

  const [editing, setEditing] = useState(false);
  const baseFor = useCallback(
    (edits: Edits) =>
      applyChanges(
        { ...snapshot, contact },
        changes.map((change) => ({ ...change, decision: decisions[change.id] })),
        keptByEdits(snapshot, edits),
      ),
    [snapshot, changes, decisions, contact],
  );
  const { edits, shown, save: editSave, revision, change, retry } = useResumeEdits({
    jobId,
    resumeId,
    ownerId,
    baseFor,
    initial: savedEdits,
    version: editsVersion,
  });
  // The preview may lag a moment, so typing stays quick in a long resume.
  const preview = useDeferredValue(shown);
  const checked = useDeferredValue(edits);
  const warnings = useMemo(() => editWarnings(snapshot, checked), [snapshot, checked]);
  const score = shownScore({
    requirements: requirements ?? [],
    shownIds,
    snapshot,
    changes: changes.map((item) => ({ ...item, decision: decisions[item.id] })),
    edits: checked,
  });
  const overridden = new Set(
    changes.filter((item) => overrides(edits, item, snapshot)).map(({ id }) => id),
  );

  /**
   * One save at a time, even after a navigation has dropped the one before.
   * The warning is set here: effects stop while the screen is not shown.
   */
  function save(ids: string[], run: () => Promise<SaveOutcome>) {
    const saves = book.current!;
    const seq = ++saves.saves;
    ids.forEach((id) => saves.latest.set(id, seq));
    saves.pending += 1;
    setCloseWarning(warningKey, true);
    setBusy((current) => ({
      ...current,
      ...Object.fromEntries(ids.map((id) => [id, (current[id] ?? 0) + 1])),
    }));

    saves.queue = saves.queue.then(async () => {
      let outcome: SaveOutcome;
      try {
        outcome = await run();
      } catch {
        outcome = { status: "failed", error: UNREACHED };
      }
      const newest = ids.filter((id) => saves.latest.get(id) === seq);
      const error = outcome.status === "failed" ? outcome.error : null;
      newest.forEach((id) =>
        error === null ? saves.failed.delete(id) : saves.failed.add(id),
      );
      saves.pending -= 1;
      setCloseWarning(warningKey, saves.pending > 0 || saves.failed.size > 0);

      setBusy((current) => ({
        ...current,
        ...Object.fromEntries(ids.map((id) => [id, current[id] - 1])),
      }));
      setErrors((current) => ({
        ...without(current, newest),
        ...(error !== null && Object.fromEntries(newest.map((id) => [id, error]))),
      }));
      if (outcome.status === "saved" && outcome.decisions) {
        const saved = outcome.decisions;
        setDecisions((current) => ({
          ...current,
          ...Object.fromEntries(newest.map((id) => [id, saved[id] ?? current[id]])),
        }));
      }
    });
  }

  function decide(id: string, decision: Decision) {
    setDecisions((current) => ({ ...current, [id]: decision }));
    save([id], () => decideChangeAction(id, decision, ownerId));
  }

  const open = changes.filter(
    ({ id, flag }) => decisions[id] === "PENDING" && !flag,
  );

  function acceptAll() {
    const ids = open.map(({ id }) => id);
    setDecisions((current) => ({
      ...current,
      ...Object.fromEntries(ids.map((id) => [id, "ACCEPTED" as const])),
    }));
    save(ids, () => acceptAllAction(resumeId, ids, ownerId));
  }

  function saveAllAgain() {
    // The button goes once they are saved, so focus moves off it first.
    status.current?.focus();
    failures.forEach((id) => decide(id, decisions[id]));
  }

  const count = (decision: Decision) =>
    changes.filter(({ id }) => decisions[id] === decision).length;

  return (
    <PreviewSplit workLabel="Review" profile={preview}>
      <h1 className="wrap-anywhere text-title font-semibold">{jobName}</h1>
      <Link className="inline-flex min-h-11 items-center self-start underline" href={`/jobs/${jobId}`}>
        Back to the analysis
      </Link>
      <div className="flex gap-2">
        {[
          { label: "Changes", edit: false },
          { label: "Edit resume", edit: true },
        ].map(({ label, edit }) => (
          <Button
            key={label}
            type="button"
            variant="outline"
            className="min-h-11 aria-pressed:bg-accent"
            aria-pressed={editing === edit}
            disabled={!hydrated}
            onClick={() => setEditing(edit)}
          >
            {label}
          </Button>
        ))}
      </div>
      {/* Seen from either view: edits can lower the score too. */}
      <ShownScore requirements={requirements?.length ?? null} score={score} />
      <SaveProblem save={editSave} onRetry={retry} />
      {/* Offered once all is stored, or the next screen could show less. */}
      {!unsaved && (editSave.status === "idle" || editSave.status === "saved") ? (
        <Link
          className={buttonVariants({ className: "min-h-11 self-start" })}
          href={`/jobs/${jobId}/export`}
        >
          Continue to export
        </Link>
      ) : (
        <div className="flex flex-col items-start gap-1">
          <Button
            type="button"
            className="min-h-11"
            disabled
            // Reachable, so that the reason is heard too.
            focusableWhenDisabled
            aria-describedby="export-waits"
          >
            Continue to export
          </Button>
          {/* Said here, as what failed may be in the view that is hidden. */}
          <p id="export-waits" className="text-sm text-muted-foreground">
            {failures.length > 0
              ? "A choice isn’t saved. See Changes."
              : "Available once everything is saved."}
          </p>
        </div>
      )}
      {/* Hidden, not removed, so half-typed fields survive the switch. */}
      <div className={editing ? "" : "hidden"}>
        <EditResume
          key={revision}
          profile={shown}
          onChange={change}
          save={editSave}
          warnings={warnings}
          ready={hydrated}
        />
      </div>
      <div className={`flex-col gap-4 ${editing ? "hidden" : "flex"}`}>
        {changes.length > 0 ? (
          <div className="flex flex-col items-start gap-2">
            <p ref={status} role="status" tabIndex={-1} className="text-sm">
              {count("ACCEPTED")} accepted, {count("REJECTED")} rejected,{" "}
              {count("PENDING")} not decided.
              {saving ? " Saving…" : failures.length > 0 ? " Not all saved." : null}
            </p>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              // Waits for what is unsaved, or it could accept a change just rejected.
              disabled={!hydrated || unsaved || open.length === 0}
              focusableWhenDisabled={hydrated}
              onClick={acceptAll}
            >
              Accept all
            </Button>
            <p className="text-sm text-muted-foreground">
              Changes marked “Check this” are only accepted one at a time.
            </p>
          </div>
        ) : null}
        {failures.length > 0 ? (
          <div className="flex flex-col items-start gap-2 border-l-4 border-foreground pl-3">
            <p role="alert" className="text-sm">
              {failures.length === 1
                ? "1 choice isn’t saved."
                : `${failures.length} choices aren’t saved.`}{" "}
              {errors[failures[0]]}
            </p>
            <Button type="button" variant="outline" className="min-h-11" onClick={saveAllAgain}>
              Save all again
            </Button>
          </div>
        ) : null}
        <ChangeList
          changes={reviewed}
          decisions={decisions}
          errors={errors}
          overridden={overridden}
          ready={hydrated}
          onDecide={decide}
        />
      </div>
    </PreviewSplit>
  );
}
