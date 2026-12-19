import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppBar } from "@/components/app-bar";
import { PlaceholderRows } from "@/components/placeholder-rows";
import { StatusSelect } from "@/components/job/status-select";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/require-user";
import { listJobs } from "@/lib/db/jobs";
import { hasProfile } from "@/lib/db/profile";
import { jobName } from "@/lib/job/post";

export const metadata: Metadata = { title: "Applications · ResumePro" };

const LINKS = [
  { href: "/profile", label: "Profile" },
  { href: "/account", label: "Account" },
] as const;

type JobListProps = {
  jobs: Awaited<ReturnType<typeof listJobs>>;
  ownerId: string;
};

function JobList({ jobs, ownerId }: JobListProps) {
  if (jobs.length === 0) return <p>No applications yet.</p>;

  return (
    <ul className="flex flex-col divide-y">
      {jobs.map((job) => (
        <li key={job.id} className="flex flex-wrap items-center justify-end gap-x-4 py-1">
          <div className="mr-auto min-w-0">
            <Link
              href={`/jobs/${job.id}`}
              className="wrap-anywhere inline-flex min-h-11 min-w-0 items-center underline"
            >
              {jobName(job)}
            </Link>
            <p className="text-sm text-muted-foreground">
              <time dateTime={job.createdAt.toISOString()}>
                {job.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
              </time>
              {" · "}
              {job.downloaded ? "Resume downloaded" : "Not downloaded"}
            </p>
          </div>
          <StatusSelect jobId={job.id} name={jobName(job)} status={job.status} ownerId={ownerId} />
        </li>
      ))}
    </ul>
  );
}

async function Applications() {
  const user = await requireUser();
  // A new user starts with the profile: there is nothing to tailor without one.
  if (!(await hasProfile(user.id))) redirect("/profile");
  const jobs = await listJobs(user.id);

  return (
    <>
      <AppBar email={user.email} links={LINKS} />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-title font-semibold">Applications</h1>
          <Link href="/jobs/new" data-slot="button" className={buttonVariants()}>
            New job
          </Link>
        </div>
        <JobList jobs={jobs} ownerId={user.id} />
      </main>
    </>
  );
}

export default function ApplicationsPage() {
  return (
    <Suspense
      fallback={
        <>
          <AppBar links={LINKS} />
          <PlaceholderRows wide />
        </>
      }
    >
      <Applications />
    </Suspense>
  );
}
