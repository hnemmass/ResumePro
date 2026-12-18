import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AppBar } from "@/components/app-bar";
import { ReviewScreen } from "@/components/job/review-screen";
import { PlaceholderRows } from "@/components/placeholder-rows";
import { requireUser } from "@/lib/auth/require-user";
import { getJob } from "@/lib/db/jobs";
import { getProfile } from "@/lib/db/profile";
import { getLatestTailoredResume } from "@/lib/db/resumes";
import { jobName } from "@/lib/job/post";
import { emptyProfile } from "@/lib/profile/empty";
import { profileSchema } from "@/lib/profile/schema";
import { editsSchema, NO_EDITS } from "@/lib/tailoring/edits";
import { reviewChanges } from "@/lib/tailoring/review";
import { savedRequirements } from "@/lib/tailoring/score";

export const metadata: Metadata = { title: "Review · ResumePro" };

const LINKS = [
  { href: "/profile", label: "Profile" },
  { href: "/applications", label: "Applications" },
] as const;

async function Review({
  params,
}: {
  params: PageProps<"/jobs/[id]/review">["params"];
}) {
  const user = await requireUser();
  const { id } = await params;
  const job = await getJob(user.id, id);
  if (!job) notFound();

  const tailored = await getLatestTailoredResume(user.id, job.id);
  // The profile as it was then, which the changes point into.
  const snapshot = profileSchema.safeParse(tailored?.profileSnapshot);
  if (!tailored || !snapshot.success) redirect(`/jobs/${job.id}`);

  // Throws on unreadable edits: none in their place would be saved over them.
  const edits = tailored.edits ? editsSchema.parse(tailored.edits) : NO_EDITS;
  const requirements = savedRequirements(tailored.requirements, tailored.id);
  const { contact } = (await getProfile(user.id))?.data ?? emptyProfile();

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
        contact={contact}
        snapshot={snapshot.data}
        edits={edits}
        editsVersion={tailored.editsAt?.toISOString() ?? null}
        changes={tailored.changes.map(
          ({
            id,
            kind,
            targetId,
            after,
            sourceIds,
            decision,
            flag,
            requirementIds,
          }) => ({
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
        reviewed={reviewChanges(
          tailored.changes,
          snapshot.data,
          requirements ?? [],
        )}
        requirements={requirements}
        shownIds={tailored.shownIds}
      />
    </>
  );
}

export default function ReviewPage({ params }: PageProps<"/jobs/[id]/review">) {
  return (
    <Suspense
      fallback={
        <>
          <AppBar links={LINKS} />
          <PlaceholderRows wide />
        </>
      }
    >
      <Review params={params} />
    </Suspense>
  );
}
