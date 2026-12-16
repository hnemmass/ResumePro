# Decisions

Final decisions. Newest first.

## 2026-12-16: free tier and match score

These replace the free first resume and the "no match score" cut below.

- A person who has not paid gets **one job analysis** and no tailoring. Tailoring is paid only.
- The one analysis is once per person in 24 months, even after deleting the account. Only a
  successful analysis uses it: a text that is not a job post, or a failed call, does not.
- The analysis shows a **match percentage**: how much of what the post asks the profile
  shows. It is worked out in code from the requirements, not asked of the model. A must-have
  counts twice a nice-to-have; "met" counts in full, "unclear" half, "missing" nothing. It is
  not an ATS score and the screen does not call it one.
- Until payment exists (Phase 5), the emails in `TAILOR_EMAILS` are treated as paying. The
  daily limits stay as they are.
- **Status: not built** (Phase 3, tasks 11 and 12). The analysis has only its daily limit of
  10 a person, and no match percentage is shown. The free-resume code is still in place
  (`lib/db/free-resume.ts`, `lib/db/resumes.ts`), but the tailor route always passes
  `usesFreeResume: false`, and only `TAILOR_EMAILS` may tailor. So no other person can use a
  free resume today.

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
