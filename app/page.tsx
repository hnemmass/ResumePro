import Link from "next/link";
import type { ReactNode } from "react";
import { AppBar } from "@/components/app-bar";
import {
  ChangesPreview,
  ExportPreview,
  HeroPreview,
  MatchPreview,
  ProfilePreview,
} from "@/components/landing/previews";
import { buttonVariants } from "@/components/ui/button";

const LINKS = [{ href: "/sign-in", label: "Sign in" }] as const;
const ACTION = "Try it free";

/** One step per section, named as in the app's step bar. */
const STEPS: { step: string; title: string; text: string; preview: ReactNode }[] = [
  {
    step: "Profile",
    title: "Save your experience once",
    text: "Upload your resume as a PDF, or type it in.",
    preview: <ProfilePreview />,
  },
  {
    step: "Job",
    title: "Paste a job post and see your match",
    text: "See what you meet, what’s unclear and what’s missing.",
    preview: <MatchPreview />,
  },
  {
    step: "Review",
    title: "Accept or reject each change",
    text: "Each suggestion comes from a line you wrote, with the reason beside it.",
    preview: <ChangesPreview />,
  },
  {
    step: "Export",
    title: "Download a PDF for that job",
    text: "Each resume is saved under its job. Your profile stays as it was.",
    preview: <ExportPreview />,
  },
];

const QUESTIONS: { question: string; answer: ReactNode }[] = [
  {
    question: "Is it free?",
    answer:
      "Your first job analysis is free. Suggested changes come with the paid plan.",
  },
  {
    question: "Can it add skills or numbers I don’t have?",
    answer:
      "No. Every change starts from your profile. Anything that goes further is marked “Check this” and needs your decision.",
  },
  {
    question: "Does it change my saved profile?",
    answer:
      "No. Each tailored resume is a separate version saved under its job.",
  },
  {
    question: "What happens to my data?",
    answer: (
      <>
        The{" "}
        <Link className="underline" href="/privacy">
          privacy page
        </Link>{" "}
        says what we keep, who processes it and for how long.
      </>
    ),
  },
];

const WIDTH = "mx-auto w-full max-w-[1100px] px-4 split:px-6";

export default function Home() {
  return (
    <>
      <AppBar links={LINKS} />
      <main className="flex-1">
        <section
          aria-labelledby="hero"
          className={`${WIDTH} grid items-center gap-10 py-12 split:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] split:py-20`}
        >
          <div className="flex min-w-0 flex-col items-start gap-5">
            <h1 id="hero" className="text-title font-bold">
              Your resume, tailored to each job you apply for
            </h1>
            <p>
              Paste a job post. See how well you match, then review each change before
              you download.
            </p>
            <Link href="/sign-in" data-slot="button" className={buttonVariants()}>
              {ACTION}
            </Link>
            <p className="text-sm text-muted-foreground">Your first job analysis is free.</p>
          </div>
          <HeroPreview />
        </section>

        <section aria-labelledby="how" className="border-t">
          <div className={`${WIDTH} flex flex-col py-12`}>
            <h2 id="how" className="text-title font-semibold">
              How it works
            </h2>
            <ol>
              {STEPS.map(({ step, title, text, preview }, index) => (
                <li
                  key={step}
                  aria-labelledby={`step-${index}`}
                  className="grid items-center gap-6 border-b py-10 last:border-b-0 split:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] split:gap-12"
                >
                  <div className="flex min-w-0 flex-col gap-2">
                    <p className="text-sm font-semibold text-primary">
                      Step {index + 1}: {step}
                    </p>
                    <h3 id={`step-${index}`} className="text-title font-semibold">
                      {title}
                    </h3>
                    <p>{text}</p>
                  </div>
                  <div className="min-w-0">{preview}</div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="questions" className="border-t bg-tint">
          <div className={`${WIDTH} flex flex-col gap-4 py-12`}>
            <h2 id="questions" className="text-title font-semibold">
              Questions
            </h2>
            <div className="flex max-w-[720px] flex-col">
              {QUESTIONS.map(({ question, answer }) => (
                <details key={question} className="group border-b border-primary/15">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">
                    {question}
                    <span aria-hidden className="text-primary group-open:hidden">
                      +
                    </span>
                    <span aria-hidden className="hidden text-primary group-open:inline">
                      −
                    </span>
                  </summary>
                  <p className="pb-4">{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="start" className={`${WIDTH} flex flex-col items-start gap-4 py-16`}>
          <h2 id="start" className="text-title font-semibold">
            Start with the resume you have
          </h2>
          <Link
            href="/sign-in"
            data-slot="button"
            className={buttonVariants({ variant: "outline" })}
          >
            {ACTION}
          </Link>
        </section>
      </main>
      {/* On the right, clear of the dev server's corner badge, which tests would click instead. */}
      <footer className={`${WIDTH} flex justify-end border-t py-4 text-sm`}>
        <Link className="inline-flex min-h-11 items-center underline" href="/privacy">
          Privacy
        </Link>
      </footer>
    </>
  );
}
