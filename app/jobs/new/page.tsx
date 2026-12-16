import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AppBar } from "@/components/app-bar";
import { NewJobForm } from "@/components/job/new-job-form";
import { PlaceholderRows } from "@/components/placeholder-rows";
import { PreviewSplit } from "@/components/preview-split";
import { requireUser } from "@/lib/auth/require-user";
import { getProfile } from "@/lib/db/profile";
import { analysisAllowance } from "@/lib/job/allowance";
import { emptyProfile, isBlankProfile } from "@/lib/profile/empty";

export const metadata: Metadata = { title: "New job · ResumePro" };

/** Time for the token count and the call to Claude, with room to spare. */
export const maxDuration = 90;

const LINKS = [
  { href: "/profile", label: "Profile" },
  { href: "/applications", label: "Applications" },
] as const;

async function NewJob() {
  const user = await requireUser();
  const profile = (await getProfile(user.id))?.data ?? emptyProfile();
  const allowance = await analysisAllowance(user);

  return (
    <>
      <AppBar email={user.email} links={LINKS} />
      <PreviewSplit workLabel="Edit" profile={profile}>
        <h1 className="text-title font-semibold">Paste the job post</h1>
        {isBlankProfile(profile) ? (
          <p>
            Your profile is empty, so there is nothing to compare a job with.{" "}
            <Link href="/profile" className="underline">
              Add your experience first
            </Link>
            .
          </p>
        ) : (
          // Keyed, so typed text never carries over to another account.
          <NewJobForm key={user.id} ownerId={user.id} allowance={allowance} />
        )}
      </PreviewSplit>
    </>
  );
}

export default function NewJobPage() {
  return (
    <Suspense
      fallback={
        <>
          <AppBar links={LINKS} />
          <PlaceholderRows wide />
        </>
      }
    >
      <NewJob />
    </Suspense>
  );
}
