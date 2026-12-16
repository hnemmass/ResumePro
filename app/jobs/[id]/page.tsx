import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppBar } from "@/components/app-bar";
import { AnalyzeAgain } from "@/components/job/analyze-again";
import { ChangeList } from "@/components/job/change-list";
import { Requirements } from "@/components/job/requirements";
import { TailorButton } from "@/components/job/tailor-button";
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
import { reviewChanges } from "@/lib/tailoring/review";

export const metadata: Metadata = { title: "Analysis · ResumePro" };

/** Time to analyse again from this page. */
export const maxDuration = 90;

const LINKS = [
  { href: "/profile", label: "Profile" },
  { href: "/applications", label: "Applications" },
] as const;

async function Job({ params }: { params: PageProps<"/jobs/[id]">["params"] }) {
  const user = await requireUser();
  const { id } = await params;
  const job = await getJob(user.id, id);
  if (!job) notFound();

  const profile = (await getProfile(user.id))?.data ?? emptyProfile();
  const analysis = analysisSchema.safeParse(job.analysis);
  const allowance = await analysisAllowance(user);
  const tailored = await getLatestTailoredResume(user.id, job.id);
  // The profile as it was then, which the changes point into.
  const snapshot = profileSchema.safeParse(tailored?.profileSnapshot);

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
        {tailored ? (
          <ChangeList
            changes={reviewChanges(tailored.changes, snapshot.data ?? null)}
          />
        ) : null}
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
