import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppBar } from "@/components/app-bar";
import { AnalysisScreen } from "@/components/job/analysis-screen";
import { AnalyzeAgain } from "@/components/job/analyze-again";
import { ReviewScreen } from "@/components/job/review-screen";
import { PlaceholderRows } from "@/components/placeholder-rows";
import { StepBar } from "@/components/step-bar";
import { requireUser } from "@/lib/auth/require-user";
import { getJob } from "@/lib/db/jobs";
import { getProfile } from "@/lib/db/profile";
import { getLatestTailoredResume } from "@/lib/db/resumes";
import { analysisAllowance } from "@/lib/job/allowance";
import { jobName } from "@/lib/job/post";
import { analysisSchema } from "@/lib/job/schema";
import { showRequirements } from "@/lib/job/summary";
import { emptyProfile } from "@/lib/profile/empty";
import { profileSchema } from "@/lib/profile/schema";
import { mayTailor } from "@/lib/tailoring/access";
import { editsSchema, NO_EDITS } from "@/lib/tailoring/edits";
import { reviewChanges } from "@/lib/tailoring/review";
import { savedRequirements } from "@/lib/tailoring/score";

export const metadata: Metadata = { title: "Review · ResumePro" };

/** Time to analyse again from this page. */
export const maxDuration = 90;

const LINKS = [
  { href: "/applications", label: "Applications" },
  { href: "/profile", label: "Profile" },
  { href: "/account", label: "Account" },
] as const;

/** Analysis and review are one step: the analysis first, then the changes. */
async function Review({ params }: { params: PageProps<"/jobs/[id]">["params"] }) {
  const user = await requireUser();
  const { id } = await params;
  const job = await getJob(user.id, id);
  if (!job) notFound();

  const profile = (await getProfile(user.id))?.data ?? emptyProfile();
  const analysis = analysisSchema.safeParse(job.analysis);
  // Checked again: the profile may have changed since.
  const requirements = analysis.success
    ? showRequirements(analysis.data.requirements, profile)
    : null;
  const allowance = await analysisAllowance(user);
  const canTailor = mayTailor(user);
  const tailored = await getLatestTailoredResume(user.id, job.id);
  // The profile as it was then, which the changes point into.
  const snapshot = profileSchema.safeParse(tailored?.profileSnapshot);
  const analyzeAgain = (
    <AnalyzeAgain key={job.id} jobId={job.id} ownerId={user.id} allowance={allowance} />
  );

  if (!tailored || !snapshot.success) {
    return (
      <>
        <AppBar email={user.email} links={LINKS} />
        <AnalysisScreen
          key={job.id}
          jobId={job.id}
          jobName={jobName(job)}
          ownerId={user.id}
          profile={profile}
          requirements={requirements}
          canTailor={canTailor}
          note={
            tailored
              ? "The last tailored version can't be opened. Tailor your resume again."
              : undefined
          }
        >
          {analyzeAgain}
        </AnalysisScreen>
      </>
    );
  }

  // Throws on unreadable edits: none in their place would be saved over them.
  const edits = tailored.edits ? editsSchema.parse(tailored.edits) : NO_EDITS;
  const saved = savedRequirements(tailored.requirements, tailored.id);

  return (
    <>
      <AppBar email={user.email} links={LINKS} />
      <ReviewScreen
        // A new version starts with its own choices.
        key={tailored.id}
        jobId={job.id}
        jobName={jobName(job)}
        resumeId={tailored.id}
        ownerId={user.id}
        contact={profile.contact}
        snapshot={snapshot.data}
        edits={edits}
        editsVersion={tailored.editsAt?.toISOString() ?? null}
        changes={tailored.changes.map(
          ({ id, kind, targetId, after, sourceIds, decision, flag, requirementIds }) => ({
            id,
            kind,
            targetId,
            after,
            sourceIds,
            decision,
            flag,
            requirementIds,
          }),
        )}
        reviewed={reviewChanges(tailored.changes, snapshot.data, saved ?? [])}
        requirements={saved}
        shownIds={tailored.shownIds}
        summary={requirements}
        canTailor={canTailor}
        analyzeAgain={analyzeAgain}
      />
    </>
  );
}

export default function ReviewPage({ params }: PageProps<"/jobs/[id]">) {
  return (
    <Suspense
      fallback={
        <>
          <AppBar links={LINKS} />
          <div className="flex-1">
            <PlaceholderRows wide />
          </div>
          <StepBar current="Review" />
        </>
      }
    >
      <Review params={params} />
    </Suspense>
  );
}
