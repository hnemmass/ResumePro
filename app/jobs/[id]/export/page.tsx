import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AppBar } from "@/components/app-bar";
import { DownloadPdf } from "@/components/job/download-pdf";
import { PlaceholderRows } from "@/components/placeholder-rows";
import { PreviewSplit } from "@/components/preview-split";
import { requireUser } from "@/lib/auth/require-user";
import { getJob } from "@/lib/db/jobs";
import { getLatestTailoredResume } from "@/lib/db/resumes";
import { jobName } from "@/lib/job/post";
import { currentResume } from "@/lib/tailoring/current";

export const metadata: Metadata = { title: "Export · ResumePro" };

const LINKS = [
  { href: "/profile", label: "Profile" },
  { href: "/applications", label: "Applications" },
] as const;

/** What the PDF will and will not hold of the suggested changes. */
function Report({ decisions }: { decisions: string[] }) {
  if (decisions.length === 0) return <p>No changes were suggested for this job.</p>;

  const count = (decision: string) =>
    decisions.filter((other) => other === decision).length;
  const pending = count("PENDING");

  return (
    <div>
      <p>
        {count("ACCEPTED")} accepted, {count("REJECTED")} rejected, {pending} not
        decided.
      </p>
      {pending > 0 ? (
        <p className="font-semibold">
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
      <AppBar email={user.email} links={LINKS} />
      <PreviewSplit workLabel="Export" profile={resume}>
        <h1 className="wrap-anywhere text-title font-semibold">{jobName(job)}</h1>
        <Link
          className="inline-flex min-h-11 items-center self-start underline"
          href={`/jobs/${job.id}/review`}
        >
          Back to the review
        </Link>
        <Report decisions={decisions} />
        {/* A changed resume starts over: the last download is not of it. */}
        <DownloadPdf
          key={`${tailored.id} ${JSON.stringify(resume)}`}
          resumeId={tailored.id}
        />
      </PreviewSplit>
    </>
  );
}

export default function ExportPage({ params }: PageProps<"/jobs/[id]/export">) {
  return (
    <Suspense
      fallback={
        <>
          <AppBar links={LINKS} />
          <PlaceholderRows wide />
        </>
      }
    >
      <Export params={params} />
    </Suspense>
  );
}
