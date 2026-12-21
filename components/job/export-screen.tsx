"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { setStatusAction } from "@/app/applications/actions";
import { EstimatedProgress } from "@/components/estimated-progress";
import { PreviewSplit } from "@/components/preview-split";
import { StepBar } from "@/components/step-bar";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/components/use-hydrated";
import type { Profile } from "@/lib/profile/schema";
import { requestPdf } from "@/lib/tailoring/pdf-request";

/** Long enough for a slow browser to have taken the file. */
const KEEP_FILE_MS = 60_000;

/** The PDF is drawn on the server, usually in a few seconds. */
const USUAL_BUILD_MS = 4_000;
const STAGES = [
  { from: 0, text: "Laying out your pages" },
  { from: 50, text: "Building your PDF" },
];

type State =
  | { status: "idle" | "building" | "downloaded" }
  | { status: "failed"; error: string };

/** Hands the browser a file to save under `name`. */
function save(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), KEEP_FILE_MS);
}

type Props = {
  jobId: string;
  resumeId: string;
  ownerId: string;
  /** "Your resume for Contoso". */
  heading: string;
  resume: Profile;
  /** What the PDF holds of the suggested changes. */
  report: ReactNode;
  /** Only a draft is offered "Mark as applied": a later status is never undone. */
  draft: boolean;
};

/** The last step: one button that downloads, then what to do next. */
export function ExportScreen({
  jobId,
  resumeId,
  ownerId,
  heading,
  resume,
  report,
  draft,
}: Props) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [state, setState] = useState<State>({ status: "idle" });
  // Set at once, so a double press does not ask twice.
  const busy = useRef(false);
  const building = state.status === "building";
  const [marking, startMarking] = useTransition();
  const [markError, setMarkError] = useState<string | null>(null);

  async function download() {
    if (busy.current) return;
    busy.current = true;
    setState({ status: "building" });
    const result = await requestPdf(resumeId);
    busy.current = false;
    if (result.status === "failed") return setState(result);
    save(result.file, result.name);
    setState({ status: "downloaded" });
  }

  function markApplied() {
    setMarkError(null);
    startMarking(async () => {
      const outcome = await setStatusAction(jobId, "APPLIED", ownerId).catch(() => ({
        status: "failed" as const,
        error: "We couldn't save the status. Check your connection and try again.",
      }));
      if (outcome.status === "failed") return setMarkError(outcome.error);
      router.push("/applications");
    });
  }

  return (
    <>
      <PreviewSplit workLabel="Export" profile={resume}>
        <h1 className="wrap-anywhere text-title font-semibold">{heading}</h1>
        {report}
        {building ? (
          <EstimatedProgress label="Building your PDF" expectedMs={USUAL_BUILD_MS} stages={STAGES} />
        ) : null}
        <p
          role="status"
          className={
            state.status === "downloaded"
              ? "rounded-md bg-success-soft px-3 py-2 font-semibold text-success"
              : undefined
          }
        >
          {state.status === "downloaded"
            ? `Your PDF has been downloaded.${draft ? " Did you send it?" : ""}`
            : null}
        </p>
        {state.status === "downloaded" ? (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            {draft ? (
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={marking}
                onClick={markApplied}
              >
                Mark as applied
              </Button>
            ) : null}
            <Link href="/jobs/new" className="inline-flex min-h-11 items-center underline">
              Add another job
            </Link>
          </div>
        ) : null}
        {markError ? (
          <p role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
            {markError}
          </p>
        ) : null}
        {state.status === "failed" ? (
          <p role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
            {state.error}
          </p>
        ) : null}
        <Link
          className="inline-flex min-h-11 items-center self-start underline"
          href={`/jobs/${jobId}`}
        >
          Back to the review
        </Link>
      </PreviewSplit>
      <StepBar current="Export">
        <Button
          type="button"
          className="w-full split:w-auto"
          disabled={!hydrated || building}
          focusableWhenDisabled={hydrated}
          onClick={() => void download()}
        >
          Download PDF
        </Button>
      </StepBar>
    </>
  );
}
