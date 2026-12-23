import { FileTextIcon } from "lucide-react";
import "@/templates/fonts/preview.css";
import { STATUS, TONE } from "@/components/job/requirement-tones";
import { matchPercentage } from "@/lib/job/match";
import {
  SAMPLE_CHANGES,
  SAMPLE_JOB,
  SAMPLE_PROFILE,
  SAMPLE_REQUIREMENTS,
  type SampleChange,
} from "@/lib/landing/sample";

/**
 * Small, still pictures of each screen, drawn from one made-up person and job
 * (lib/landing/sample.ts). They show the product; nothing in them can be pressed.
 */

const RESUME_FONT = { fontFamily: "'Resume Gelasio', Georgia, serif" };
const MARK =
  "inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-primary font-sans text-xs font-semibold text-primary-foreground tabular-nums";
const PERCENT = matchPercentage(SAMPLE_REQUIREMENTS) ?? 0;
const BULLET = SAMPLE_CHANGES.find(({ from }) => from === "releases")!;
const FLAGGED = SAMPLE_CHANGES.find(({ flag }) => flag)!;

function Redline({ change }: { change: SampleChange }) {
  return (
    <>
      <del className="bg-removed-background text-removed">
        <span className="sr-only">Removed: </span>
        {SAMPLE_PROFILE.lines[change.from]}
      </del>{" "}
      <ins className="bg-accent decoration-primary decoration-2">
        <span className="sr-only">Added: </span>
        {change.after}
      </ins>
    </>
  );
}

/** The job, its match and one marked change on the page: the product in one look. */
export function HeroPreview() {
  return (
    <figure
      aria-labelledby="hero-preview"
      className="overflow-hidden rounded-lg border bg-card wrap-anywhere"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b bg-tint px-5 py-3">
        <p className="font-semibold">
          {SAMPLE_JOB.title}, {SAMPLE_JOB.company}
        </p>
        <p className="font-bold text-success tabular-nums">{PERCENT}% match</p>
      </div>
      <div className="flex flex-col gap-3 px-5 py-5 text-sm" style={RESUME_FONT}>
        <p className="text-base font-bold">{SAMPLE_PROFILE.name}</p>
        <p className="font-bold">{SAMPLE_PROFILE.role}</p>
        <p className="flex gap-3">
          <span aria-hidden className={MARK}>
            {BULLET.number}
          </span>
          <span>
            <Redline change={BULLET} />
          </span>
        </p>
        <p className="pl-9 text-muted-foreground">{SAMPLE_PROFILE.lines.notes}</p>
      </div>
      <figcaption
        id="hero-preview"
        className="flex gap-3 border-t px-5 py-3 text-sm"
      >
        <span className="sr-only">Sample resume. </span>
        <span aria-hidden className={MARK}>
          {BULLET.number}
        </span>
        <span>Why: {BULLET.reason}</span>
      </figcaption>
    </figure>
  );
}

export function ProfilePreview() {
  const { lines } = SAMPLE_PROFILE;
  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-card p-5 text-sm wrap-anywhere">
      <p className="text-base font-semibold">{SAMPLE_PROFILE.name}</p>
      <p className="font-medium">{SAMPLE_PROFILE.role}</p>
      <ul className="flex list-disc flex-col gap-1 pl-5">
        <li>{lines.releases}</li>
        <li>{lines.notes}</li>
        <li>{lines.calendar}</li>
      </ul>
      <p className="text-muted-foreground">Skills: {lines.skills}</p>
    </div>
  );
}

export function MatchPreview() {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-primary/15 bg-tint p-5">
      <p className="text-title font-bold text-success tabular-nums">{PERCENT}% match</p>
      {/* Drawn only: the number above says it. */}
      <div aria-hidden className="h-2 w-full overflow-hidden rounded-full bg-card">
        <div className="h-full rounded-full bg-success" style={{ width: `${PERCENT}%` }} />
      </div>
      <ul className="flex flex-col gap-2">
        {SAMPLE_REQUIREMENTS.map((claim) => (
          <li
            key={claim.id}
            className={`flex items-baseline gap-2 rounded-md border px-3 py-2 text-sm wrap-anywhere ${TONE[claim.status].edge}`}
          >
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${TONE[claim.status].pill}`}
            >
              {STATUS[claim.status]}
            </span>
            <span className="sr-only">:</span> {claim.text}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ChangesPreview() {
  return (
    <ul className="flex flex-col gap-3 text-sm wrap-anywhere">
      <li className="flex flex-col gap-2 rounded-lg border border-success/30 bg-card p-4">
        <p className="flex items-baseline gap-2 font-semibold">
          <span aria-hidden className={MARK}>
            {BULLET.number}
          </span>
          {BULLET.heading}
        </p>
        <p className="text-base" style={RESUME_FONT}>
          <Redline change={BULLET} />
        </p>
        <p>Why: {BULLET.reason}</p>
        <p className="font-semibold text-success">Accepted</p>
      </li>
      <li className="flex flex-col gap-2 rounded-lg border border-warning/40 bg-warning-soft/60 p-4">
        <p className="font-semibold text-warning">Check this: {FLAGGED.flag}</p>
        <p className="text-base" style={RESUME_FONT}>
          {FLAGGED.after}
        </p>
        <p className="font-semibold text-muted-foreground">Rejected</p>
      </li>
    </ul>
  );
}

export function ExportPreview() {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-success/30 bg-success-soft/60 p-5">
      <FileTextIcon aria-hidden className="size-6 shrink-0 text-success" />
      <div className="min-w-0 wrap-anywhere">
        <p className="font-semibold">Sam-Rivera-resume.pdf</p>
        <p className="text-sm">
          Saved under {SAMPLE_JOB.title}, {SAMPLE_JOB.company}
        </p>
      </div>
    </div>
  );
}
