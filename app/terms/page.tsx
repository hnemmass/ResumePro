import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";
import { FAIR_USE_TAILORINGS, PLANS } from "@/lib/billing/plans";
import { CONTACT_EMAIL, LEGAL_UPDATED, REFUND_DAYS, SELLER } from "@/lib/legal/seller";

export const metadata: Metadata = { title: "Terms · ResumePro" };

const link = (href: "/privacy" | "/refunds", label: string) => (
  <Link className="underline" href={href}>
    {label}
  </Link>
);

const SECTIONS = [
  {
    title: "Who we are",
    lines: [
      `These terms are between you and ${SELLER.name}, ${SELLER.place}, who makes and sells ResumePro (“we”). By using ResumePro you accept them.`,
    ],
  },
  {
    title: "The service",
    lines: [
      "ResumePro is software you use yourself. You save your career profile once, paste a job post, and see which of the post’s requirements your profile meets. On the paid plan, it suggests changes to your resume for that job, and you download the result as a PDF.",
      "Suggestions are made automatically from what is in your profile. They can be wrong or incomplete. You accept or reject each one, and you are responsible for the resume you send to anyone.",
      "The match percentage compares your profile with the post’s requirements, to help you edit. It is not a hiring score, and we don’t share it with employers or anyone else.",
      "We don’t write resumes by hand, apply to jobs for you or promise that you will get an interview or a job.",
    ],
  },
  {
    title: "Your account",
    lines: [
      "Sign in with an email address or Google account that is yours, and keep access to it safe.",
      "Put only true information about yourself in your profile. Don’t upload other people’s resumes without their permission.",
    ],
  },
  {
    title: "Free use, prices and payment",
    lines: [
      "Your first job analysis is free, once per person in 24 months.",
      `The paid plan costs $${PLANS.monthly.priceUsd} for ${PLANS.monthly.label} or $${PLANS.quarterly.priceUsd} for ${PLANS.quarterly.label}, in US dollars, paid in advance. Sales tax or VAT is added where it applies.`,
      "The plan renews for the same length and price until you cancel it.",
      `Fair use on the paid plan is up to 3 tailored resumes a day and ${FAIR_USE_TAILORINGS} in 30 days.`,
      "We may change prices with at least 30 days’ notice by email. A change applies from your next renewal after that notice.",
    ],
  },
  {
    title: "Paddle is our reseller",
    lines: [
      "Our order process is conducted by our online reseller Paddle.com. Paddle.com is the Merchant of Record for all our orders. Paddle takes payment, handles tax, sends invoices and answers questions about payments and returns. Paddle’s buyer terms also apply to your purchase.",
    ],
  },
  {
    title: "Cancelling and refunds",
    lines: [
      "You can cancel at any time from the link in your Paddle receipt or at paddle.net. Cancelling stops the next renewal, and the plan runs to the end of the period you paid for.",
      <>
        You can ask for a full refund within {REFUND_DAYS} days of any payment, as the{" "}
        {link("/refunds", "refund policy")} says.
      </>,
    ],
  },
  {
    title: "Your content",
    lines: [
      <>
        Your profile, job posts and resumes stay yours. We use them only to run the service, as the{" "}
        {link("/privacy", "privacy page")} says.
      </>,
      "Paste only job posts and documents you are allowed to use.",
    ],
  },
  {
    title: "Fair use",
    lines: [
      "Don’t use ResumePro for anything illegal, to mislead employers with false claims, to send spam, or to probe, overload, copy or resell the service.",
    ],
  },
  {
    title: "Ownership",
    lines: [
      "We own ResumePro, its software, design and name. You may use it while your account is open.",
    ],
  },
  {
    title: "Availability and changes",
    lines: [
      "We don’t promise that ResumePro will always be available or free of errors. Features may change or stop, and we will tell you by email first about a change that matters.",
    ],
  },
  {
    title: "Suspension and ending",
    lines: [
      "You can stop at any time and delete your account on the account page.",
      "We may suspend or close an account for a serious or repeated breach of these terms, for non-payment, or for a security or fraud risk.",
    ],
  },
  {
    title: "Liability",
    lines: [
      "ResumePro is provided “as is”. Neither side is liable for indirect losses or for lost profits, revenue or data. Our total liability is limited to what you paid us in the 12 months before the claim.",
      "Nothing here limits rights that the law doesn’t allow to be limited, including your rights as a consumer.",
    ],
  },
  {
    title: "Law",
    lines: [
      "The law of Morocco governs these terms, and the competent courts of Morocco decide disputes, unless the law where you live gives you other consumer rights.",
    ],
  },
  {
    title: "Changes to these terms",
    lines: [
      "We will email account owners about a material change at least 30 days before it takes effect. Using ResumePro after that means you accept the change.",
    ],
  },
] as const;

export default function TermsPage() {
  return (
    <LegalPage title="Terms" updated={LEGAL_UPDATED} sections={SECTIONS}>
      <p>
        Questions about these terms or your account? Email{" "}
        <a className="break-all underline" href={`mailto:${CONTACT_EMAIL}`}>
          {CONTACT_EMAIL}
        </a>
        . For a payment, invoice or refund, you can also contact Paddle at paddle.net.
      </p>
    </LegalPage>
  );
}
