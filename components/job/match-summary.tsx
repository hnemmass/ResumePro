"use client";

import { ChevronDownIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { addRequirementAction } from "@/app/jobs/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useHydrated } from "@/components/use-hydrated";
import { matchPercentage } from "@/lib/job/match";
import {
  summarizeRequirements,
  type ShownRequirement,
} from "@/lib/job/summary";

const STATUS = { met: "Met", missing: "Missing", unclear: "Unclear" };

/** Colour beside the word, never instead of it. */
const TONE = {
  met: { edge: "border-success/30 bg-success-soft/60", pill: "bg-success text-white" },
  unclear: { edge: "border-warning/30 bg-warning-soft/70", pill: "bg-warning text-white" },
  missing: { edge: "border-danger/30 bg-danger-soft/70", pill: "bg-danger text-white" },
} as const;

const LEVEL = {
  high: { text: "text-success", bar: "bg-success" },
  middle: { text: "text-warning", bar: "bg-warning" },
  low: { text: "text-danger", bar: "bg-danger" },
} as const;

const level = (percent: number) =>
  percent >= 70 ? "high" : percent >= 40 ? "middle" : "low";
const IMPORTANCE = { must: "must have", nice: "nice to have" };

type Score =
  /** No tailored version yet: the analysis's match is shown instead. */
  | { kind: "none" }
  | { kind: "shown"; value: number }
  /** A version without a score, with what to do about it. */
  | { kind: "missing"; note: string };

type Props = {
  jobId: string;
  ownerId: string;
  requirements: ShownRequirement[];
  score: Score;
  /** Said once something is added: how it reaches the resume. */
  afterAdding: string;
  /** Open when the list is the main thing on screen. */
  open?: boolean;
  /** The quiet "Analyse again", at the foot of the list. */
  children?: ReactNode;
};

function AddToProfile({
  jobId,
  ownerId,
  claim,
  describedBy,
  onAdded,
}: {
  jobId: string;
  ownerId: string;
  claim: ShownRequirement;
  /** The requirement's line, so every button says which one it adds. */
  describedBy: string;
  onAdded: (name: string) => void;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(claim.text);
  const [error, setError] = useState<string | null>(null);
  const [adding, startAdding] = useTransition();
  const opener = useRef<HTMLButtonElement>(null);
  const closed = useRef(false);

  // Back to the button once the form closes, so focus isn't lost with it.
  useEffect(() => {
    if (open || !closed.current) return;
    closed.current = false;
    opener.current?.focus();
  }, [open]);

  if (!open) {
    return (
      <Button
        ref={opener}
        type="button"
        variant="link"
        className="min-h-11 self-start px-0 text-foreground underline"
        aria-describedby={describedBy}
        disabled={!hydrated}
        onClick={() => setOpen(true)}
      >
        Add to profile
      </Button>
    );
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        startAdding(async () => {
          try {
            const result = await addRequirementAction(
              jobId,
              claim.id,
              name,
              ownerId,
            );
            if (result.status === "failed") return setError(result.error);
            onAdded(result.name);
            router.refresh();
          } catch {
            setError("We couldn't reach the server. Try again.");
          }
        });
      }}
    >
      <Label htmlFor={`${id}-name`}>Skill to add to your profile</Label>
      <p id={`${id}-hint`} className="text-sm text-muted-foreground">
        Add only what you can back up. Shorten it to the skill itself.
      </p>
      <Input
        id={`${id}-name`}
        aria-describedby={`${id}-hint`}
        className="min-h-11"
        value={name}
        maxLength={200}
        autoFocus
        onChange={(event) => setName(event.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          className="min-h-11"
          disabled={adding || !name.trim()}
        >
          {adding ? "Adding" : "Add"}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          disabled={adding}
          onClick={() => {
            closed.current = true;
            setOpen(false);
          }}
        >
          Cancel
        </Button>
      </div>
      {error ? (
        <p
          role="alert"
          className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger"
        >
          {error}
        </p>
      ) : null}
    </form>
  );
}

/** How much of the post this resume answers, with what the post asks for. */
export function MatchSummary({
  jobId,
  ownerId,
  requirements,
  score,
  afterAdding,
  open = false,
  children,
}: Props) {
  const listId = useId();
  const added = useRef<HTMLParagraphElement>(null);
  const [addedName, setAddedName] = useState<string | null>(null);
  const { met, total, missing } = summarizeRequirements(requirements);
  const match = matchPercentage(requirements);

  function onAdded(name: string) {
    setAddedName(name);
    // The form that had focus goes once the page is drawn again.
    requestAnimationFrame(() => added.current?.focus());
  }

  const value =
    score.kind === "shown" ? score.value : score.kind === "none" ? match : null;
  // A score that rises as changes are accepted starts low, so it stays in the accent.
  const tone =
    score.kind === "shown"
      ? { text: "text-primary", bar: "bg-primary" }
      : LEVEL[level(value ?? 0)];

  return (
    <section
      aria-label="Match"
      className="flex flex-col gap-3 rounded-lg border border-primary/15 bg-tint p-4"
    >
      {value !== null ? (
        <div className="flex flex-col gap-2">
          <p
            aria-live={score.kind === "shown" ? "polite" : undefined}
            aria-atomic={score.kind === "shown" ? true : undefined}
            className={`text-title font-bold tabular-nums ${tone.text}`}
          >
            {score.kind === "shown"
              ? `Shown clearly: ${value}%`
              : `${value}% match`}
          </p>
          {/* Drawn only: the number above says it. */}
          <div
            aria-hidden
            className="h-2 w-full overflow-hidden rounded-full bg-card"
          >
            <div
              className={`h-full rounded-full ${tone.bar}`}
              style={{ width: `${value}%` }}
            />
          </div>
        </div>
      ) : null}
      {score.kind === "missing" ? (
        <p className="text-sm text-muted-foreground">{score.note}</p>
      ) : score.kind === "shown" ? (
        <p className="text-sm text-muted-foreground">
          How much of what the post asks for a reader would see. Must-haves
          count double.
        </p>
      ) : null}
      {total > 0 ? (
        <p>
          {met} of {total} requirements met.
          {missing.length > 0 ? ` Missing: ${missing.join(", ")}.` : null}
        </p>
      ) : null}
      <p
        ref={added}
        role="status"
        tabIndex={-1}
        className="text-sm font-semibold text-success"
      >
        {addedName
          ? `Added “${addedName}” to your profile. ${afterAdding}`
          : null}
      </p>
      <details open={open} className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold [&::-webkit-details-marker]:hidden">
          {/* Laying the row out hides the browser's own marker. */}
          <ChevronDownIcon
            aria-hidden
            className="size-4 shrink-0 -rotate-90 group-open:rotate-0"
          />
          What the post asks for
        </summary>
        <ul id={listId} className="mt-2 flex flex-col gap-2">
          {requirements.map((claim) => (
            <li
              key={claim.id}
              className={`flex flex-col gap-1 rounded-lg border p-3 ${TONE[claim.status].edge}`}
            >
              <p
                id={`${listId}-${claim.id}`}
                className="flex flex-wrap items-baseline gap-x-2 wrap-anywhere"
              >
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${TONE[claim.status].pill}`}
                >
                  {STATUS[claim.status]}
                </span>
                <span className="sr-only">:</span>{" "}
                <span className="font-medium">{claim.text}</span>{" "}
                <span className="text-sm text-muted-foreground">
                  ({IMPORTANCE[claim.importance]})
                </span>
              </p>
              {claim.lines.map((line, index) => (
                <p
                  key={index}
                  className="wrap-anywhere text-sm text-muted-foreground"
                >
                  From your profile: {line}
                </p>
              ))}
              {claim.status === "met" ? null : (
                <AddToProfile
                  jobId={jobId}
                  ownerId={ownerId}
                  claim={claim}
                  describedBy={`${listId}-${claim.id}`}
                  onAdded={onAdded}
                />
              )}
            </li>
          ))}
        </ul>
        <div className="mt-2">{children}</div>
      </details>
    </section>
  );
}
