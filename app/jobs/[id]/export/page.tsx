import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AppBar, SIGNED_IN_LINKS } from "@/components/app-bar";
import { ExportScreen } from "@/components/job/export-screen";
import { PlaceholderRows } from "@/components/placeholder-rows";
import { StepBar } from "@/components/step-bar";
import { requireUser } from "@/lib/auth/require-user";
import { getJob } from "@/lib/db/jobs";
import { getLatestTailoredResume } from "@/lib/db/resumes";
import { jobName } from "@/lib/job/post";
import { currentResume } from "@/lib/tailoring/current";

export const metadata: Metadata = { title: "Export · ResumePro" };


/** What the PDF will and will not hold of the suggested changes. */
function Report({ decisions }: { decisions: string[] }) {
  if (decisions.length === 0) {
    return <p className="rounded-lg border border-primary/15 bg-tint p-4">No changes were suggested for this job.</p>;
  }

  const count = (decision: string) =>
    decisions.filter((other) => other === decision).length;
  const pending = count("PENDING");

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-primary/15 bg-tint p-4">
      <p>
        <span className="font-semibold text-success">
          {count("ACCEPTED")} {count("ACCEPTED") === 1 ? "change" : "changes"} accepted
        </span>
        , {count("REJECTED")} rejected.
      </p>
      {pending > 0 ? (
        <p className="rounded-md bg-warning-soft px-3 py-1.5 text-sm font-semibold text-warning">
          {pending === 1
            ? "The change you haven't decided on is left out."
            : `The ${pending} changes you haven't decided on are left out.`}
        </p>
      ) : null}
    </div>
  );
}

async function Export({
  params,
}: {
  params: PageProps<"/jobs/[id]/export">["params"];
}) {
  const user = await requireUser();
  const { id } = await params;
  const job = await getJob(user.id, id);
  if (!job) notFound();

  const tailored = await getLatestTailoredResume(user.id, job.id);
  if (!tailored) redirect(`/jobs/${job.id}`);
  const resume = await currentResume(user.id, tailored);
  if (!resume) redirect(`/jobs/${job.id}`);
  const decisions = tailored.changes.map(({ decision }) => decision);

  return (
    <>
      <AppBar email={user.email} links={SIGNED_IN_LINKS} />
      <ExportScreen
        // A changed resume starts over: the last download is not of it.
        key={`${tailored.id} ${JSON.stringify(resume)}`}
        jobId={job.id}
        resumeId={tailored.id}
        ownerId={user.id}
        heading={`Your resume for ${job.company || jobName(job)}`}
        resume={resume}
        report={<Report decisions={decisions} />}
        draft={job.status === "DRAFT"}
      />
    </>
  );
}

export default function ExportPage({ params }: PageProps<"/jobs/[id]/export">) {
  return (
    <Suspense
      fallback={
        <>
          <AppBar links={SIGNED_IN_LINKS} />
          <div className="flex-1">
            <PlaceholderRows wide />
          </div>
          <StepBar current="Export" />
        </>
      }
    >
      <Export params={params} />
    </Suspense>
  );
}
