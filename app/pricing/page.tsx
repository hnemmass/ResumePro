import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";
import { buttonVariants } from "@/components/ui/button";
import { REFUND_DAYS } from "@/lib/legal/seller";
import { FAIR_USE_TAILORINGS, PLAN_KEYS, PLANS } from "@/lib/billing/plans";

export const metadata: Metadata = { title: "Pricing · ResumePro" };

const perMonth = (key: (typeof PLAN_KEYS)[number]) =>
  (PLANS[key].priceUsd / PLANS[key].months).toFixed(2);

const SECTIONS = [
  {
    title: "Free",
    lines: [
      "Save your profile: upload your resume as a PDF, or type it in.",
      "One job analysis: paste a job post and see what you meet, what’s unclear and what’s missing.",
    ],
  },
  {
    title: "Paid plan",
    lines: [
      "A resume tailored to each job, with every suggested change shown for you to accept or reject.",
      "As many job analyses as you need.",
      "A PDF of each tailored resume, saved under its job. Your profile stays as it was.",
      `Up to 3 tailored resumes a day, and ${FAIR_USE_TAILORINGS} in 30 days.`,
    ],
  },
] as const;

export default function PricingPage() {
  return (
    <LegalPage
      title="Pricing"
      intro={
        <ul className="flex flex-col gap-2">
          {PLAN_KEYS.map((key) => (
            <li
              key={key}
              className="flex flex-wrap items-baseline gap-x-3 rounded-lg border border-primary/15 bg-tint px-4 py-3"
            >
              <span className="mr-auto font-semibold">{PLANS[key].label}</span>
              <span className="font-semibold">${PLANS[key].priceUsd}</span>
              {PLANS[key].months > 1 ? (
                <span className="text-sm text-muted-foreground">(${perMonth(key)} a month)</span>
              ) : null}
            </li>
          ))}
        </ul>
      }
      sections={SECTIONS}
    >
      <p>
        Prices are in US dollars. Sales tax or VAT is added at checkout where it applies. The plan
        renews for the same length and price until you cancel it, and you can cancel at any time.
        You can ask for a full refund within {REFUND_DAYS} days of any payment (
        <Link className="underline" href="/refunds">
          refund policy
        </Link>
        ).
      </p>
      <Link href="/sign-in" data-slot="button" className={buttonVariants({ className: "self-start" })}>
        Try it free
      </Link>
    </LegalPage>
  );
}
