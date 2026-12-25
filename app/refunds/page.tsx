import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { CONTACT_EMAIL, LEGAL_UPDATED, REFUND_DAYS, SELLER } from "@/lib/legal/seller";

export const metadata: Metadata = { title: "Refunds · ResumePro" };

const SECTIONS = [
  {
    title: "Who handles refunds",
    lines: [
      `ResumePro is sold by ${SELLER.name} through Paddle.com. Paddle is the reseller and Merchant of Record for every order, and it issues all refunds.`,
    ],
  },
  {
    title: "Try it first",
    lines: [
      "Your first job analysis is free, with no card, so you can see how ResumePro reads a job post before you pay.",
    ],
  },
  {
    title: `Full refund within ${REFUND_DAYS} days`,
    lines: [
      `You can ask for a full refund within ${REFUND_DAYS} days of any payment, your first payment or a renewal, on the 1-month or 3-month plan. You don’t need to give a reason.`,
      `After ${REFUND_DAYS} days, a payment isn’t refunded for the rest of the period it paid for, unless the law where you live gives you a right to a refund.`,
    ],
  },
  {
    title: "How to ask",
    lines: [
      "Find your order at paddle.net with the email address you paid with, or use the link in your Paddle receipt.",
      <>
        Or email{" "}
        <a className="break-all underline" href={`mailto:${CONTACT_EMAIL}`}>
          {CONTACT_EMAIL}
        </a>
        .
      </>,
      `The money goes back to the card or account you paid with, usually within ${REFUND_DAYS} days of the refund being approved. Paddle may refuse a refund where it suspects fraud or abuse of refunds.`,
    ],
  },
  {
    title: "What a refund changes",
    lines: [
      "A refund ends that plan. Your profile, job posts and the resumes you made stay in your account until you delete it.",
    ],
  },
  {
    title: "Cancelling without a refund",
    lines: [
      "Cancel from the link in your Paddle receipt or at paddle.net. The plan runs to the end of the period you paid for, and nothing more is charged.",
    ],
  },
] as const;

export default function RefundsPage() {
  return <LegalPage title="Refunds" updated={LEGAL_UPDATED} sections={SECTIONS} />;
}
