import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppBar, SIGNED_IN_LINKS } from "@/components/app-bar";
import { PlaceholderRows } from "@/components/placeholder-rows";
import { StatusSelect } from "@/components/job/status-select";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/require-user";
import { listJobs } from "@/lib/db/jobs";
import { hasProfile } from "@/lib/db/profile";
import { jobName } from "@/lib/job/post";

export const metadata: Metadata = { title: "Applications · ResumePro" };

type JobListProps = {
  jobs: Awaited<ReturnType<typeof listJobs>>;
  ownerId: string;
};

/** The date, then where the job stands: downloaded, or what is left to do. */
function stateOf(job: JobListProps["jobs"][number]): string {
  if (job.downloaded) return "resume downloaded";
  if (job.left === null) return "not tailored yet";
  if (job.left === 0) return "reviewed, not downloaded";
  return `${job.left} ${job.left === 1 ? "change" : "changes"} left to review`;
}

const STATE_TONE = {
  done: "font-semibold text-success",
  open: "font-semibold text-warning",
  quiet: "",
} as const;

const toneOf = (job: JobListProps["jobs"][number]) =>
  job.downloaded
    ? "done"
    : job.left !== null && job.left > 0
      ? "open"
      : "quiet";

function JobList({ jobs, ownerId }: JobListProps) {
  if (jobs.length === 0) {
    return (
      <p>No applications yet. Add a job post to tailor your resume to it.</p>
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {jobs.map((job) => (
        <li
          key={job.id}
          className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1 rounded-lg border bg-card px-4 py-3"
        >
          <div className="mr-auto min-w-0">
            <h2 className="font-semibold">
              <Link
                href={`/jobs/${job.id}`}
                className="wrap-anywhere inline-flex min-h-11 min-w-0 items-center hover:underline"
              >
                {jobName(job)}
              </Link>
            </h2>
            <p className="text-sm text-muted-foreground">
              <time dateTime={job.createdAt.toISOString()}>
                {job.createdAt.toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                })}
              </time>
              , <span className={STATE_TONE[toneOf(job)]}>{stateOf(job)}</span>
            </p>
          </div>
          {job.left !== null && job.left > 0 && !job.downloaded ? (
            <Link
              href={`/jobs/${job.id}`}
              aria-label={`Continue review of ${jobName(job)}`}
              data-slot="button"
              className={buttonVariants({
                variant: "outline",
                className: "min-h-11",
              })}
            >
              Continue review
            </Link>
          ) : null}
          {/* Kept beside it, so a job left half-reviewed can still be closed. */}
          <StatusSelect
            jobId={job.id}
            name={jobName(job)}
            status={job.status}
            ownerId={ownerId}
          />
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
      <AppBar
        email={user.email}
        links={SIGNED_IN_LINKS}
        current="/applications"
      />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-title font-semibold">Applications</h1>
          <Link
            href="/jobs/new"
            data-slot="button"
            className={buttonVariants({ className: "min-h-11" })}
          >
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
          <AppBar links={SIGNED_IN_LINKS} current="/applications" />
          <PlaceholderRows wide />
        </>
      }
    >
      <Applications />
    </Suspense>
  );
}
