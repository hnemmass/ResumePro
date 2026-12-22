"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { PreviewSplit } from "@/components/preview-split";
import { StepBar } from "@/components/step-bar";
import { Button, buttonVariants } from "@/components/ui/button";
import { useHydrated } from "@/components/use-hydrated";
import type { Profile } from "@/lib/profile/schema";
import type { ShownRequirement } from "@/lib/job/summary";
import { MatchSummary } from "./match-summary";
import { TailorProgress, useTailor } from "./use-tailor";

type Props = {
  jobId: string;
  jobName: string;
  ownerId: string;
  profile: Profile;
  /** Null for a job with no analysis that can be read. */
  requirements: ShownRequirement[] | null;
  canTailor: boolean;
  /** Said above the rest, such as why the last version can't be opened. */
  note?: string;
  /** The quiet "Analyse again". */
  children: ReactNode;
};

/** Review before there is a tailored version: the analysis, and one button on. */
export function AnalysisScreen({
  jobId,
  jobName,
  ownerId,
  profile,
  requirements,
  canTailor,
  note,
  children,
}: Props) {
  const hydrated = useHydrated();
  const tailoring = useTailor(jobId, ownerId);

  return (
    <>
      <PreviewSplit workLabel="Review" profile={profile}>
        <h1 className="wrap-anywhere text-title font-semibold">{jobName}</h1>
        {note ? <p>{note}</p> : null}
        <TailorProgress tailoring={tailoring} />
        {requirements ? (
          <MatchSummary
            jobId={jobId}
            ownerId={ownerId}
            requirements={requirements}
            score={{ kind: "none" }}
            afterAdding={
              canTailor
                ? "Tailor your resume to use it."
                : "It's used in your next analysis."
            }
            open
          >
            {children}
          </MatchSummary>
        ) : (
          <>
            <p>This job has no analysis yet.</p>
            {children}
          </>
        )}
        {canTailor ? (
          <p className="text-sm text-muted-foreground">
            Tailoring reads your profile, without contact details, and this post.{" "}
            <Link className="underline" href="/privacy">
              How we handle your data
            </Link>
          </p>
        ) : (
          <p>Suggested changes to your resume come with the paid plan.</p>
        )}
      </PreviewSplit>
      <StepBar current="Review">
        {canTailor ? (
          <Button
            type="button"
            className="w-full split:w-auto"
            disabled={!hydrated || tailoring.writing}
            focusableWhenDisabled={tailoring.writing}
            onClick={tailoring.tailor}
          >
            Tailor my resume
          </Button>
        ) : (
          <Link
            data-slot="button"
            className={buttonVariants({ className: "w-full split:w-auto" })}
            href="/upgrade"
          >
            See the paid plan
          </Link>
        )}
      </StepBar>
    </>
  );
}
