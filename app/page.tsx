import Link from "next/link";
import { AppBar } from "@/components/app-bar";
import { SampleResume } from "@/components/sample-resume";
import { buttonVariants } from "@/components/ui/button";

const LINKS = [{ href: "/sign-in", label: "Sign in" }] as const;

export default function Home() {
  return (
    <>
      <AppBar links={LINKS} aligned />
      <main className="mx-auto grid w-full max-w-[1200px] items-start gap-8 px-4 py-8 split:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] split:px-6">
        <div className="flex min-w-0 flex-col items-start gap-4 split:self-center">
          <h1 className="text-title font-semibold">
            See every change before it goes on your resume
          </h1>
          <p>
            Paste a job post. ResumePro suggests edits from your own experience,
            marks each one on the page, and you accept or reject it.
          </p>
          <Link href="/sign-in" data-slot="button" className={buttonVariants()}>
            Try it free
          </Link>
          {/* Remove once visitors can tailor. */}
          <p className="text-sm font-semibold">
            Suggested changes aren&apos;t available yet. Job analysis is.
          </p>
          <p className="text-sm text-muted-foreground">
            Your first job analysis is free.
          </p>
          <Link className="inline-flex min-h-11 items-center text-sm underline" href="/privacy">
            Privacy
          </Link>
        </div>
        <SampleResume />
      </main>
    </>
  );
}
