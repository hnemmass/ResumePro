# Decisions

Final decisions. Newest first.

## 2026-12-14: the writing model

- Sonnet 5.5 writes the tailored resume. It costs less than Opus 5.5.
- Chosen by the owner after live runs on one sample post, with a made-up profile and then a
  real resume. The 20-job test set in `PLAN.md` has not been run, so the phase gate is open.

## 2026-12-14: limits and abuse

- Imports: 5 a day per person, 100 a day for the whole app. Raise `appMax` in
  `lib/ai/import.ts` as users grow.
- The sign-in email is behind Cloudflare Turnstile. Google sign-in has Google's own checks.
- Deleting an account keeps its usage rows with no name on them. A scrambled email is kept
  until the daily limit no longer needs it.
- To build with tailoring, not before: the free first resume is once per person. Keep a
  scrambled email and the date, with its own secret, written only when the free resume is
  used, erased after 24 months, and stated in the privacy text.

## 2026-12-12: Phase 1

- Better Auth replaces Auth.js ([announcement](https://github.com/nextauthjs/next-auth/discussions/13252)).
- Resend sends the sign-in emails.
- Account deletion is built in Phase 1.

## 2026-12-12: from the design work

- Each change in review shows the profile line it came from.
- "Accept all" skips flagged changes; each needs its own decision.
- v1 is light theme and English resumes only.

## 2026-12-12: v1 scope cuts

From `PRODUCT-BRIEF.md`, applied to `PLAN.md` sections 3 and 4.

- Job input is pasted text only. URL input moves to 1.1.
- One tailoring level (balanced). Light and strong come later.
- One ATS-safe template.
- Job analysis shows requirements met or missing, with no match score.
- Account and data deletion is in v1.
- The fact check also flags inflated scope or seniority.
