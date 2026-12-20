import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AppBar } from "@/components/app-bar";
import { NewJobForm } from "@/components/job/new-job-form";
import { PlaceholderRows } from "@/components/placeholder-rows";
import { StepBar } from "@/components/step-bar";
import { buttonVariants } from "@/components/ui/button";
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

/** There is nothing to compare a post with, so the next step goes back. */
function EmptyProfile() {
  return (
    <>
      <main className="mx-auto flex w-full max-w-[592px] flex-1 flex-col gap-4 px-4 py-8">
        <h1 className="text-title font-semibold">Paste the job post</h1>
        <p>Your profile is empty, so there is nothing to compare a job with.</p>
      </main>
      <StepBar current="Job">
        <Link
          href="/profile"
          data-slot="button"
          className={buttonVariants({ className: "w-full split:w-auto" })}
        >
          Add your experience
        </Link>
      </StepBar>
    </>
  );
}

async function NewJob() {
  const user = await requireUser();
  const profile = (await getProfile(user.id))?.data ?? emptyProfile();
  const allowance = await analysisAllowance(user);

  return (
    <>
      <AppBar email={user.email} links={LINKS} />
      {isBlankProfile(profile) ? (
        <EmptyProfile />
      ) : (
        // Keyed, so typed text never carries over to another account.
        <NewJobForm key={user.id} ownerId={user.id} allowance={allowance} />
      )}
    </>
  );
}

export default function NewJobPage() {
  return (
    <Suspense
      fallback={
        <>
          <AppBar links={LINKS} />
          <div className="flex-1">
            <PlaceholderRows />
          </div>
          <StepBar current="Job" />
        </>
      }
    >
      <NewJob />
    </Suspense>
  );
}
