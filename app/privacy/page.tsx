import type { Metadata } from "next";
import Link from "next/link";
import { AppBar } from "@/components/app-bar";
import { SiteFooter } from "@/components/site-footer";
import { CONTACT_EMAIL as CONTACT } from "@/lib/legal/seller";

export const metadata: Metadata = { title: "Privacy · ResumePro" };

const SECTIONS = [
  {
    title: "What we keep",
    lines: [
      "Your email address and name. If you sign in with Google, also your picture address, your Google account number, an encrypted key from Google and what it lets us read.",
      "Your profile, the job posts you paste, what we find in them and your tailored resumes.",
      "A record of each AI request: when it was made, its size and its cost.",
      "When you use your free analysis, a scrambled form of your email address and the date.",
      "Your IP address and browser with each sign-in, to keep your account safe. They are erased when you sign out, or within about a day after the sign-in expires.",
      "A short count of requests from your IP address, to stop abuse. It is erased within two days.",
    ],
  },
  {
    title: "Who else handles it",
    lines: [
      "Anthropic runs the AI. A PDF you import is sent whole, and we don't keep the file. To compare a job post or tailor a resume, we send the whole post and your profile without its contact section.",
      "Hetzner runs the server in Finland that hosts the site and stores the database.",
      "Resend sends the sign-in email, Cloudflare checks that you are not a robot, and Google signs you in if you choose it.",
      "Paddle.com sells the paid plan as our reseller. We send it your email address and an account number, so your payment opens the right account. Paddle collects your payment details itself, and we never see your card number.",
    ],
  },
  {
    title: "When you delete your account",
    lines: [
      "Your profile, job posts and resumes are deleted.",
      "The record of AI requests is kept with no name on it.",
      "A scrambled form of your email address is kept for up to two days, so that signing up again does not reset the daily limits.",
      "If you used your free analysis, a scrambled form of your email address and the date are kept for 24 months from the day you used it, so that it is not given twice in that time.",
    ],
  },
] as const;

export default function PrivacyPage() {
  return (
    <>
      <AppBar links={[{ href: "/sign-in", label: "Sign in" }]} />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-8">
        <h1 className="text-title font-semibold">Privacy</h1>
        {SECTIONS.map((section) => (
          <section key={section.title} className="flex flex-col gap-2">
            <h2 className="font-semibold text-primary">{section.title}</h2>
            <ul className="flex list-disc flex-col gap-1 pl-5">
              {section.lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        ))}
        <p>
          You can delete your account on the{" "}
          <Link className="underline" href="/account">
            account page
          </Link>
          .
        </p>
        <p>
          Questions about your data? Email{" "}
          <a className="break-all underline" href={`mailto:${CONTACT}`}>
            {CONTACT}
          </a>
          .
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
