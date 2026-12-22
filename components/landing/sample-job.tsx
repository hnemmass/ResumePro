import { FileTextIcon } from "lucide-react";
import type { ReactNode } from "react";
import { IMPORTANCE, STATUS, TONE } from "@/components/job/requirement-tones";
import { matchPercentage } from "@/lib/job/match";
import {
  SAMPLE_CHANGES,
  SAMPLE_JOB,
  SAMPLE_PROFILE,
  SAMPLE_REQUIREMENTS,
  type SampleChange,
} from "@/lib/landing/sample";
import { MarkedResume } from "./marked-resume";

const TEXT = "wrap-anywhere whitespace-pre-line";

/** One block of the example, named by the step it belongs to. */
function Block({
  step,
  title,
  id,
  children,
}: {
  step: string;
  title: string;
  id: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div>
        <p className="text-sm font-semibold text-primary">{step}</p>
        <h3 id={id} className="font-semibold">
          {title}
        </h3>
      </div>
      {children}
    </section>
  );
}

function Match() {
  const percent = matchPercentage(SAMPLE_REQUIREMENTS) ?? 0;
  const met = SAMPLE_REQUIREMENTS.filter(({ status }) => status === "met").length;

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-primary/15 bg-tint p-4">
      <p className="text-title font-bold text-success tabular-nums">{percent}% match</p>
      {/* Drawn only: the number above says it. */}
      <div aria-hidden className="h-2 w-full overflow-hidden rounded-full bg-card">
        <div className="h-full rounded-full bg-success" style={{ width: `${percent}%` }} />
      </div>
      <p>
        {met} of {SAMPLE_REQUIREMENTS.length} requirements met. Must-haves count
        double.
      </p>
      <ul className="flex flex-col gap-2">
        {SAMPLE_REQUIREMENTS.map((claim) => (
          <li
            key={claim.id}
            className={`flex flex-col gap-1 rounded-lg border p-3 ${TONE[claim.status].edge}`}
          >
            <p className="flex flex-wrap items-baseline gap-x-2 wrap-anywhere">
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
            {claim.sourceIds.map((line) => (
              <p key={line} className="wrap-anywhere text-sm text-muted-foreground">
                From your profile: {SAMPLE_PROFILE.lines[line]}
              </p>
            ))}
            {claim.note ? <p className="text-sm">{claim.note}</p> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Change({ change }: { change: SampleChange }) {
  const accepted = change.decision === "accepted";
  const id = `sample-change-${change.number}`;

  return (
    <li
      aria-labelledby={id}
      className={`flex flex-col gap-2 rounded-lg border p-4 ${
        change.flag ? "border-warning/40 bg-warning-soft/60" : "border-success/30 bg-card"
      }`}
    >
      <h4 id={id} className="flex items-baseline gap-2 text-sm font-semibold wrap-anywhere">
        <span
          aria-hidden
          className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground tabular-nums"
        >
          {change.number}
        </span>
        <span className="sr-only">Change {change.number}: </span>
        {change.heading}
      </h4>
      {change.flag ? (
        <p className="text-sm font-semibold text-warning">Check this: {change.flag}</p>
      ) : null}
      <div>
        <p className="text-sm text-muted-foreground">From your profile</p>
        <p className={`${TEXT} text-muted-foreground`}>
          {SAMPLE_PROFILE.lines[change.from]}
        </p>
      </div>
      <div>
        <p className="text-sm text-muted-foreground">On this resume</p>
        <p className={TEXT}>{change.after}</p>
      </div>
      <p className="text-sm">Why: {change.reason}</p>
      <p
        className={`text-sm font-semibold ${accepted ? "text-success" : "text-muted-foreground"}`}
      >
        {accepted ? "Accepted" : "Rejected"}
      </p>
    </li>
  );
}

/** One made-up job, from the pasted post to the PDF, beside the page it makes. */
export function SampleJob() {
  return (
    <section
      aria-labelledby="sample-job"
      className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 py-12 split:px-6"
    >
      <div className="flex max-w-2xl flex-col gap-2">
        <h2 id="sample-job" className="text-title font-semibold">
          See it on one job
        </h2>
        <p>
          Sam saved a profile and pasted a post for a {SAMPLE_JOB.title.toLowerCase()} at{" "}
          {SAMPLE_JOB.company}. This is what ResumePro showed, step by step.
        </p>
      </div>
      <div className="grid items-start gap-8 split:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-8">
          <Block step="Job" title="The post Sam pasted" id="sample-post">
            <div className="flex flex-col gap-2 rounded-lg border bg-card p-4">
              <p className="font-semibold">
                {SAMPLE_JOB.title}, {SAMPLE_JOB.company}
              </p>
              <p className="text-sm text-muted-foreground">{SAMPLE_JOB.post}</p>
            </div>
          </Block>
          <Block step="Review" title="How Sam’s profile matches the post" id="sample-match">
            <Match />
          </Block>
          <Block step="Review" title="Suggested changes, each one checked" id="sample-changes">
            <p className="text-sm text-muted-foreground">
              Every change starts from a line Sam already wrote. A change that goes
              further than the profile is marked “Check this”.
            </p>
            <ol className="flex flex-col gap-3">
              {SAMPLE_CHANGES.map((change) => (
                <Change key={change.number} change={change} />
              ))}
            </ol>
          </Block>
          <Block step="Export" title="A PDF for this job" id="sample-export">
            <div className="flex items-center gap-3 rounded-lg border border-success/30 bg-success-soft/60 p-4">
              <FileTextIcon aria-hidden className="size-6 shrink-0 text-success" />
              <div className="min-w-0">
                <p className="font-semibold wrap-anywhere">
                  Sam-Rivera-resume.pdf
                </p>
                <p className="text-sm">
                  Saved under {SAMPLE_JOB.title}, {SAMPLE_JOB.company}. Sam’s profile
                  stays as it was.
                </p>
              </div>
            </div>
          </Block>
        </div>
        <div className="min-w-0 split:sticky split:top-6">
          <MarkedResume />
        </div>
      </div>
    </section>
  );
}
