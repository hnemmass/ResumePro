import Link from "next/link";
import { AppBar } from "@/components/app-bar";
import { SampleJob } from "@/components/landing/sample-job";
import { buttonVariants } from "@/components/ui/button";

const LINKS = [{ href: "/sign-in", label: "Sign in" }] as const;

/** The same four steps as the step bar inside the app. */
const STEPS = [
  {
    name: "Profile",
    text: "Upload the resume you have, or type it in. You save it once.",
  },
  {
    name: "Job",
    text: "Paste a job post. The title and company are read from it.",
  },
  {
    name: "Review",
    text: "See your match: what you meet, what’s unclear and what’s missing. Then go through the suggested changes, each tied to a line in your profile.",
    note: "Suggested changes come with the paid plan.",
  },
  {
    name: "Export",
    text: "Download a clean PDF, saved under that job. Your profile never changes.",
  },
] as const;

export default function Home() {
  return (
    <>
      <AppBar links={LINKS} />
      <main className="flex-1">
        <section
          aria-labelledby="hero"
          className="mx-auto grid w-full max-w-[1200px] items-start gap-10 px-4 pt-12 pb-8 split:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] split:px-6 split:pt-20"
        >
          <div className="flex min-w-0 flex-col items-start gap-5">
            <h1 id="hero" className="text-title font-bold">
              A resume for each job, built only from what you’ve done
            </h1>
            <p>
              Save your experience once. Paste a job post, and ResumePro shows how well
              you match it, what’s missing, and which changes would help. Every change
              comes from your own profile, and you accept or reject each one before
              you download.
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Link href="/sign-in" data-slot="button" className={buttonVariants()}>
                Try it free
              </Link>
              <p className="text-sm text-muted-foreground">
                Your first job analysis is free.
              </p>
            </div>
          </div>
          <section
            aria-labelledby="how"
            className="flex min-w-0 flex-col gap-4 rounded-lg border border-primary/15 bg-tint p-6"
          >
            <h2 id="how" className="font-semibold">
              How it works
            </h2>
            <ol className="flex flex-col gap-4">
              {STEPS.map((step, index) => (
                <li key={step.name} className="flex gap-3">
                  <span
                    aria-hidden
                    className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground tabular-nums"
                  >
                    {index + 1}
                  </span>
                  <div className="flex min-w-0 flex-col gap-1">
                    <p className="font-semibold">{step.name}</p>
                    <p className="text-sm">{step.text}</p>
                    {"note" in step ? (
                      <p className="text-sm text-muted-foreground">{step.note}</p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </section>
        <SampleJob />
        <section aria-labelledby="start" className="border-t bg-tint">
          <div className="mx-auto flex w-full max-w-[1200px] flex-col items-start gap-3 px-4 py-12 split:px-6">
            <h2 id="start" className="text-title font-semibold">
              Start with the resume you have
            </h2>
            <p className="max-w-2xl">
              Upload a PDF and your profile fills in. Then paste the job you want next.
            </p>
            <Link
              href="/sign-in"
              data-slot="button"
              className={buttonVariants({ variant: "outline" })}
            >
              Create your profile
            </Link>
          </div>
        </section>
      </main>
      {/* On the right, clear of the dev server's corner badge, which tests would click instead. */}
      <footer className="mx-auto flex w-full max-w-[1200px] justify-end px-4 py-6 text-sm split:px-6">
        <Link className="inline-flex min-h-11 items-center underline" href="/privacy">
          Privacy
        </Link>
      </footer>
    </>
  );
}
