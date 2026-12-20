"use client";

import Link from "next/link";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  acceptAllAction,
  decideChangeAction,
  type SaveOutcome,
} from "@/app/jobs/[id]/review/actions";
import { PreviewSplit } from "@/components/preview-split";
import { SaveProblem } from "@/components/save-problem";
import { StepBar } from "@/components/step-bar";
import { Button, buttonVariants } from "@/components/ui/button";
import { useHydrated } from "@/components/use-hydrated";
import { setCloseWarning } from "@/lib/profile/close-warning";
import type { Profile } from "@/lib/profile/schema";
import { applyChanges, type Decided } from "@/lib/tailoring/apply";
import { pageMarks } from "@/lib/tailoring/marks";
import { editWarnings, keptByEdits, overrides, type Edits } from "@/lib/tailoring/edits";
import type { Requirement } from "@/lib/job/schema";
import type { ReviewedChange } from "@/lib/tailoring/review";
import { shownScore, type ScoredChange } from "@/lib/tailoring/score";
import { ChangeList } from "./change-list";
import { EditResume } from "./edit-resume";
import type { ShownRequirement } from "@/lib/job/summary";
import { MatchSummary } from "./match-summary";
import { ReplaceDialog } from "./replace-dialog";
import { arrivedKey, TailorProgress, useTailor } from "./use-tailor";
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
  /** The analysis against the profile as it is now; null if it can't be read. */
  summary: ShownRequirement[] | null;
  canTailor: boolean;
  /** The quiet "Analyse again". */
  analyzeAgain: ReactNode;
};

/** Each change's place in the page, for "Next change". */
const changeAnchor = (id: string) => `change-${id}`;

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
  summary,
  canTailor,
  analyzeAgain,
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
  const [previewing, setPreviewing] = useState(false);
  const tailoring = useTailor(jobId, ownerId);
  const replaceDialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  /** Focus goes with the view, as the button pressed is hidden by it. */
  const moved = useRef(false);
  const [arrived, setArrived] = useState(false);

  // A version that just arrived is announced, and focus starts on it.
  useEffect(() => {
    let fresh = false;
    try {
      fresh = sessionStorage.getItem(arrivedKey(jobId)) !== null;
      sessionStorage.removeItem(arrivedKey(jobId));
    } catch {
      return;
    }
    // Not cancelled: the key is gone, so a second run in development finds nothing.
    if (fresh) requestAnimationFrame(() => setArrived(true));
  }, [jobId]);

  const hasChanges = changes.length > 0;
  useEffect(() => {
    if (arrived) (hasChanges ? status.current : heading.current)?.focus();
  }, [arrived, hasChanges]);

  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    (editing ? backButton : editButton).current?.focus();
  }, [editing]);

  function switchView(edit: boolean) {
    moved.current = true;
    setEditing(edit);
  }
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
  const left = changes.filter(({ id }) => decisions[id] === "PENDING");
  const stored = !unsaved && (editSave.status === "idle" || editSave.status === "saved");

  /** Brings one change into view, and its buttons into reach. */
  // Kept the same between renders, so the page is not drawn again for it.
  const showChange = useCallback((id: string) => {
    setEditing(false);
    setPreviewing(false);
    // Shown on the next frame, once the list is no longer hidden.
    requestAnimationFrame(() => {
      const item = document.getElementById(changeAnchor(id));
      item?.scrollIntoView({ block: "center" });
      item?.focus({ preventScroll: true });
    });
  }, []);

  /** The next undecided change, after the one in focus. */
  function nextChange() {
    const focused = reviewed.findIndex(
      ({ id }) => document.activeElement?.closest(`#${CSS.escape(changeAnchor(id))}`) != null,
    );
    const order = [...reviewed.slice(focused + 1), ...reviewed.slice(0, focused + 1)];
    const next = order.find(({ id }) => decisions[id] === "PENDING");
    if (next) showChange(next.id);
  }

  // From the deferred edits, as the page is: typing stays quick in a long resume.
  const marks = useMemo(
    () =>
      pageMarks(
        changes,
        decisions,
        snapshot,
        new Set(changes.filter((item) => overrides(checked, item, snapshot)).map(({ id }) => id)),
      ),
    [changes, decisions, snapshot, checked],
  );

  const exportWaits = failures.length > 0
    ? "A choice isn’t saved. See the changes."
    : "Available once everything is saved.";

  return (
    <>
      <PreviewSplit
        workLabel="Review"
        profile={preview}
        previewing={previewing}
        onPreviewingChange={setPreviewing}
        marks={marks}
        onMark={showChange}
      >
        <h1 ref={heading} tabIndex={-1} className="wrap-anywhere text-title font-semibold">
          {jobName}
        </h1>
        <TailorProgress tailoring={tailoring} />
        {arrived && changes.length === 0 ? (
          <p role="status">New suggestions are ready.</p>
        ) : null}
        {summary ? (
          <MatchSummary
            jobId={jobId}
            ownerId={ownerId}
            requirements={summary}
            score={
              score === null
                ? {
                    kind: "missing",
                    note:
                      requirements === null
                        ? "This version was written before scores. Write new suggestions to see one."
                        : "No score for this version. Analyse the job again, then write new suggestions.",
                  }
                : { kind: "shown", value: score }
            }
            afterAdding="Write new suggestions to use it in this resume."
          >
            {analyzeAgain}
          </MatchSummary>
        ) : null}
        <SaveProblem save={editSave} onRetry={retry} />
        {/* Hidden, not removed, so half-typed fields survive the switch. */}
        <div className={editing ? "flex flex-col gap-4" : "hidden"}>
          <Button
            ref={backButton}
            type="button"
            variant="link"
            className="min-h-11 self-start px-0 text-foreground underline"
            disabled={!hydrated}
            onClick={() => switchView(false)}
          >
            Back to the changes
          </Button>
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
                {/* Said as they arrive, until the first choice. */}
                {arrived && count("PENDING") === changes.length
                  ? `${changes.length} ${changes.length === 1 ? "change" : "changes"} suggested. `
                  : null}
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
                Accept all unflagged
              </Button>
            </div>
          ) : null}
          {failures.length > 0 ? (
            <div className="flex flex-col items-start gap-2 rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-danger">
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
            anchor={changeAnchor}
          />
          <div className="flex flex-wrap gap-x-6">
            <Button
              ref={editButton}
              type="button"
              variant="link"
              className="min-h-11 px-0 text-foreground underline"
              disabled={!hydrated}
              onClick={() => switchView(true)}
            >
              Edit the whole resume
            </Button>
            {canTailor ? (
              <Button
                type="button"
                variant="link"
                className="min-h-11 px-0 text-foreground underline"
                disabled={!hydrated || tailoring.writing}
                // The dialog gives focus back here while the new version is written.
                focusableWhenDisabled={tailoring.writing}
                onClick={() => replaceDialog.current?.showModal()}
              >
                Write new suggestions
              </Button>
            ) : null}
          </div>
        </div>
      </PreviewSplit>
      <ReplaceDialog
        ref={replaceDialog}
        onReplace={() => {
          setCloseWarning(warningKey, false);
          tailoring.tailor();
        }}
      />
      <StepBar current="Review">
        {left.length > 0 ? (
          <>
            {stored ? (
              <Link className="inline-flex min-h-11 items-center underline" href={`/jobs/${jobId}/export`}>
                Skip to export
              </Link>
            ) : null}
            <Button
              type="button"
              className="w-full split:w-auto"
              disabled={!hydrated}
              onClick={nextChange}
            >
              Next change ({left.length} left)
            </Button>
          </>
        ) : stored ? (
          <Link
            data-slot="button"
            className={buttonVariants({ className: "w-full split:w-auto" })}
            href={`/jobs/${jobId}/export`}
          >
            Continue to export
          </Link>
        ) : (
          <div className="flex w-full flex-col items-stretch gap-1 split:w-auto split:items-end">
            <Button
              type="button"
              className="w-full split:w-auto"
              disabled
              // Reachable, so that the reason is heard too.
              focusableWhenDisabled
              aria-describedby="export-waits"
            >
              Continue to export
            </Button>
            <p id="export-waits" className="text-sm text-muted-foreground">
              {exportWaits}
            </p>
          </div>
        )}
      </StepBar>
    </>
  );
}
