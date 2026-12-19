import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppBar } from "@/components/app-bar";
import { AnalyzeAgain } from "@/components/job/analyze-again";
import { Requirements } from "@/components/job/requirements";
import { TailorButton } from "@/components/job/tailor-button";
import { buttonVariants } from "@/components/ui/button";
import { PlaceholderRows } from "@/components/placeholder-rows";
import { PreviewSplit } from "@/components/preview-split";
import { requireUser } from "@/lib/auth/require-user";
import { getJob } from "@/lib/db/jobs";
import { getProfile } from "@/lib/db/profile";
import { getLatestTailoredResume } from "@/lib/db/resumes";
import { analysisAllowance } from "@/lib/job/allowance";
import { jobName } from "@/lib/job/post";
import { analysisSchema, checkSources } from "@/lib/job/schema";
import { sourceLines } from "@/lib/job/sources";
import { emptyProfile } from "@/lib/profile/empty";
import { profileSchema } from "@/lib/profile/schema";
import { mayTailor } from "@/lib/tailoring/access";

export const metadata: Metadata = { title: "Analysis · ResumePro" };

/** Time to analyse again from this page. */
export const maxDuration = 90;

const LINKS = [
  { href: "/profile", label: "Profile" },
  { href: "/applications", label: "Applications" },
] as const;

/** The screen's main action, once there is a tailored version. */
function ReviewLink({ jobId, count }: { jobId: string; count: number }) {
  return (
    <>
      {count === 0 ? <p>No changes suggested for this job.</p> : null}
      <Link
        className={buttonVariants({ className: "min-h-11 self-start" })}
        href={`/jobs/${jobId}/review`}
      >
        {count === 0
          ? "Open the tailored resume"
          : `Review ${count} suggested ${count === 1 ? "change" : "changes"}`}
      </Link>
    </>
  );
}

async function Job({ params }: { params: PageProps<"/jobs/[id]">["params"] }) {
  const user = await requireUser();
  const { id } = await params;
  const job = await getJob(user.id, id);
  if (!job) notFound();

  const profile = (await getProfile(user.id))?.data ?? emptyProfile();
  const analysis = analysisSchema.safeParse(job.analysis);
  const allowance = await analysisAllowance(user);
  const tailored = await getLatestTailoredResume(user.id, job.id);
  // The review screen cannot draw a version whose saved profile cannot be read.
  const readable = profileSchema.safeParse(tailored?.profileSnapshot).success;

  return (
    <>
      <AppBar email={user.email} links={LINKS} />
      <PreviewSplit workLabel="Analysis" profile={profile}>
        <h1 className="wrap-anywhere text-title font-semibold">{jobName(job)}</h1>
        {analysis.success ? (
          <Requirements
            // Checked again: the profile may have changed since.
            requirements={checkSources(analysis.data.requirements, profile)}
            sources={sourceLines(profile)}
          />
        ) : (
          <p>This job has no analysis yet.</p>
        )}
        <AnalyzeAgain
          key={job.id}
          jobId={job.id}
          ownerId={user.id}
          allowance={allowance}
        />
        {tailored && readable ? (
          <ReviewLink jobId={job.id} count={tailored.changes.length} />
        ) : null}
        {tailored && !readable ? (
          <p>The last tailored version can&apos;t be opened. Tailor again.</p>
        ) : null}
        {mayTailor(user) ? (
          <TailorButton
            key={`tailor-${job.id}`}
            jobId={job.id}
            ownerId={user.id}
            again={tailored !== null}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            Tailoring your resume to this job isn&apos;t available yet.
          </p>
        )}
      </PreviewSplit>
    </>
  );
}

export default function JobPage({ params }: PageProps<"/jobs/[id]">) {
  return (
    <Suspense
      fallback={
        <>
          <AppBar links={LINKS} />
          <PlaceholderRows wide />
        </>
      }
    >
      <Job params={params} />
    </Suspense>
  );
}
