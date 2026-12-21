import { useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import type { ReviewedChange } from "@/lib/tailoring/review";
import type { Decision } from "./review-screen";

const TEXT = "wrap-anywhere whitespace-pre-line";
const REMOVED = "rounded-md bg-removed-background px-2 py-1 text-removed";

/** The card's colour shows where the change stands, beside its words. */
const DECIDED_EDGE: Record<Decision, string> = {
  PENDING: "bg-card",
  ACCEPTED: "border-success/40 bg-success-soft/50",
  REJECTED: "bg-muted/40",
};

const DECIDED: Record<Decision, string> = {
  PENDING: "Not decided",
  ACCEPTED: "Accepted",
  REJECTED: "Rejected",
};

const CHOICES = [
  { label: "Accept", decision: "ACCEPTED" },
  { label: "Reject", decision: "REJECTED" },
  { label: "Undo", decision: "PENDING" },
] as const;

type ChangeProps = {
  change: ReviewedChange;
  /** Its place in the list, shown as the change's number. */
  number: number;
  /** The element id "Next change" moves to. */
  anchorId: string;
  decision: Decision;
  /** Why the choice on screen is not saved. */
  error: string | undefined;
  ready: boolean;
  /** An edit of the person's own is used in this change's place. */
  edited: boolean;
  onDecide: (id: string, decision: Decision) => void;
};

/** Every word here is plain text: a model wrote it, so nothing is linked. */
function Change({
  change,
  number,
  anchorId,
  decision,
  error,
  ready,
  edited,
  onDecide,
}: ChangeProps) {
  const id = useId();
  const { kind, heading, before, after, reason, sources, leftOut, flag } =
    change;
  const { highlights } = change;
  const chosen = useRef<HTMLButtonElement>(null);

  return (
    <li
      id={anchorId}
      tabIndex={-1}
      aria-labelledby={id}
      className={`flex scroll-mt-4 flex-col gap-2 rounded-lg border p-4 outline-none focus:ring-3 focus:ring-ring/50 ${
        flag ? "border-warning/40 bg-warning-soft/60" : DECIDED_EDGE[decision]
      }`}
    >
      <h3
        id={id}
        className="flex items-baseline gap-2 wrap-anywhere text-sm font-semibold"
      >
        <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground tabular-nums">
          {number}
        </span>
        {heading}
      </h3>
      {flag ? (
        <p className="wrap-anywhere text-sm font-semibold text-warning">
          Check this: {flag}
        </p>
      ) : null}
      <div>
        <p className="text-sm text-muted-foreground">Before</p>
        <p className={`${TEXT} ${kind === "REWRITE" ? REMOVED : ""}`}>
          {before}
        </p>
      </div>
      <div>
        <p className="text-sm text-muted-foreground">After</p>
        <p id={`${id}-after`} className={TEXT}>
          {after}
        </p>
      </div>
      {leftOut.length > 0 ? (
        <div>
          <p className="text-sm text-muted-foreground">Left out</p>
          <p className={`${TEXT} ${REMOVED}`}>{leftOut.join("\n")}</p>
        </div>
      ) : null}
      <p className="wrap-anywhere text-sm">Why: {reason}</p>
      {highlights.length > 0 ? (
        <p className="wrap-anywhere text-sm">
          Highlights: {highlights.join("; ")}
          {flag
            ? ". This change doesn’t raise the score while marked “Check this”."
            : null}
        </p>
      ) : null}
      {edited ? (
        <p className="text-sm font-semibold">
          You edited this, so your version is used.
        </p>
      ) : null}
      {sources.map((line, index) => (
        <p key={index} className="wrap-anywhere text-sm text-muted-foreground">
          From your profile: {line}
        </p>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        {CHOICES.map((choice) => {
          const undo = choice.decision === "PENDING";
          const idle = undo && decision === "PENDING";
          return (
            <Button
              key={choice.label}
              ref={decision === choice.decision ? chosen : undefined}
              // Says which change, as every change has the same three.
              aria-describedby={`${id} ${id}-after`}
              type="button"
              variant="outline"
              className="min-h-11 aria-pressed:border-foreground aria-pressed:bg-accent"
              aria-pressed={undo ? undefined : decision === choice.decision}
              // Kept focusable, so that focus stays put after an undo.
              disabled={!ready || idle}
              focusableWhenDisabled={ready}
              onClick={() => onDecide(change.id, choice.decision)}
            >
              {choice.label}
            </Button>
          );
        })}
        <span
          className={`text-sm ${decision === "ACCEPTED" ? "font-semibold text-success" : "text-muted-foreground"}`}
        >
          {DECIDED[decision]}
        </span>
      </div>
      {error ? (
        <div className="flex flex-col items-start gap-2 rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-danger">
          <p className="text-sm">Not saved. {error}</p>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            aria-describedby={`${id} ${id}-after`}
            onClick={() => {
              // This button goes once saved, so focus moves off it first.
              chosen.current?.focus();
              onDecide(change.id, decision);
            }}
          >
            Save again
          </Button>
        </div>
      ) : null}
    </li>
  );
}

type ListProps = Pick<ChangeProps, "ready" | "onDecide"> & {
  changes: ReviewedChange[];
  anchor: (id: string) => string;
  decisions: Record<string, Decision>;
  errors: Record<string, string>;
  overridden: Set<string>;
};

export function ChangeList({
  changes,
  anchor,
  decisions,
  errors,
  overridden,
  ...rest
}: ListProps) {
  const id = useId();

  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="font-semibold">
        Suggested changes
      </h2>
      {changes.length === 0 ? (
        <p>No changes suggested for this job.</p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Written by AI. Check every change before you use it. Tailoring
            doesn&apos;t change your profile.
          </p>
          <ol className="flex flex-col gap-3">
            {changes.map((change, index) => (
              <Change
                key={change.id}
                change={change}
                number={index + 1}
                anchorId={anchor(change.id)}
                decision={decisions[change.id]}
                error={errors[change.id]}
                edited={overridden.has(change.id)}
                {...rest}
              />
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
