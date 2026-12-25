# Decisions

Final decisions. Newest first.

## 2026-12-25: Paddle checkout

Hamza approved resumepro.dev in his Paddle account and made the two prices, so Paddle is the
checkout provider, not Whop (`docs/paddle.md`).

- **Overlay checkout** with Paddle.js on `/upgrade`, prefilled with the sign-in email, which
  can't be changed there, so the receipt and the account match.
- **Custom data** `{ app: "resumepro", user_id }` ties the subscription to the account and keeps
  Billing Watchdog's subscriptions on the same Paddle account apart.
- **Access follows the subscription:** to the end of each paid period; unchanged while Paddle
  retries a card; ended when cancelled, paused until resumed.
- **Deleting an account cancels its subscription at once**, before anything is removed.
- **Still Hamza's call:** raising the app-wide limit of 30 tailorings a day, which caps what
  tailoring can cost in a day.

## 2026-12-25: ready for Paddle's website review

Hamza's ask: check ResumePro against what Paddle asks for, as was done for Billing Watchdog,
so that resumepro.dev is approved the first time it is added to his Paddle account.

- **Public pages:** `/pricing`, `/terms` and `/refunds` join `/privacy`. A footer on every
  public page links to all four and to the contact address. Prices come from
  `lib/billing/plans.ts`; seller, contact and refund window from `lib/legal/seller.ts`.
- **Seller:** the Terms name Hamza Nemmassi (El Hajeb, Morocco) as maker and seller, and
  Paddle.com as reseller and Merchant of Record, the same as Billing Watchdog's pages.
- **Refunds:** a full refund within 14 days of any payment, as on Billing Watchdog
  (recommended; Hamza can change `REFUND_DAYS`).
- **No AI wording:** the Terms say suggestions are "made automatically" and are reviewed by
  the person, and that the match percentage is not a hiring score. Only Privacy names
  Anthropic, as decided on 2026-12-22.
- **Paddle in Privacy:** Privacy says Paddle receives the email address and an account number.

## 2026-12-22 (evening): a shorter landing page, one step per section

Hamza's words: the landing page had "too many informations and nothing is clear"; keep each
step "clear and separate", explain the service "in an ordered way", and use unslop-anything.

- **Hero:** one headline, one sentence, one button, and a small picture of the product (the
  job, its match and one marked change). Under 40 words.
- **How it works:** four sections named like the app's step bar (Profile, Job, Review,
  Export), each with a title, one sentence and one small picture. This replaces the long
  worked example from earlier today.
- **Details behind questions:** price, "Check this" flags, the profile staying unchanged and
  data handling sit in four closed questions, so they are there without crowding the page.
- Checked with unslop-anything's web rules (hero visible at 1280 by 800, under 80 words a
  screen, no invented claims, no icon-card grids). Its detector finds nothing on the page.

## 2026-12-22: hosting on the shared Hetzner server, not Vercel

Hamza's words: Vercel at $20 a month "is a lot"; move to the server Billing Watchdog uses.

- ResumePro runs on the Hetzner CX23 in Helsinki with Billing Watchdog. ResumePro's Caddy is
  the front door for both sites (`docs/deploy.md`, part 8).
- Postgres 17 runs on the same server; the data moved off Neon the same day, with nightly
  backups at 02:30 UTC. Neon's free plan would have paused the database after 100 compute-hours
  a month.
- Deploys are by hand after each merge: `git pull --ff-only && deploy/scripts/deploy.sh`.
- Vercel is disconnected, and `vercel.json` and `scripts/vercel-build.mjs` are removed. The
  privacy page names Hetzner in place of Vercel and Neon.

## 2026-12-22: landing page shows the whole job, and no AI wording

Hamza's words: the landing page "doesn't show what we actually do", the sample showed only
rewording, and no page should talk about AI except privacy.

- **The landing page walks through one made-up job:** the post, the match (score and each
  requirement met, unclear or missing), four suggested changes (one flagged "Check this" and
  rejected), the PDF, and the marked page beside them. Its data is in
  `lib/landing/sample.ts`, and a test checks that the score is the one the app would work out.
- **"Suggested changes aren't available yet" is gone** (it replaced the 2026-12-19 line).
  The How it works list says "Suggested changes come with the paid plan" instead, the same
  words as the Review screen, since a free visitor still can't tailor.
- **No page names AI, Claude or Anthropic except Privacy.** Where a screen sends data out
  (job post, PDF import, tailoring), it now says what is read and links to Privacy, which
  still names every processor. `tests/no-ai-wording.test.ts` keeps it that way. The admin
  page says "cost" instead of "AI cost".

## 2026-12-21: admin page (defaults Claude chose)

- **Who is an admin:** the verified addresses in `ADMIN_EMAILS`. Anyone else gets "not
  found", so the address gives nothing away. The admin page is reached from Account.
- **What it shows:** people (newest 50, or a search by email), who has the paid plan, AI cost
  by kind over 24 hours and 30 days, and each person's cost and tailorings over 30 days.
- **What it changes:** it gives the paid plan by hand for 1 month, 3 months or with no end,
  and ends what was given by hand. It won't give the plan to an unverified address, which
  could not use it. Every grant and end records the admin's email.

## 2026-12-21: paywall, before checkout (defaults Claude chose)

Hamza asked for the paywall and admin page. The checkout provider (Whop or his Paddle seller
account) and hosting (Vercel Pro or a free server) are still his to choose, so nothing here
costs money or opens an account. Each default below changes in one place.

- **Paid access is a row.** `paid_access` holds one row per grant: by hand from the admin
  page, or later from checkout. A person has the paid plan while a row is open (started,
  not ended, not revoked). Deleting the account removes its rows.
- **One interface for checkout.** `lib/billing/checkout.ts` is where Whop or Paddle plugs
  in: an adapter gives the checkout page's address and reads the provider's webhook, and
  `/api/billing/webhook` saves it. Until one is added, the upgrade screen says "Checkout
  opens soon" and the webhook answers 404.
- **Prices on the upgrade screen** are the suggested ones from `PLAN.md`: $12 for 1 month,
  $29 for 3 months, in `lib/billing/plans.ts`. The landing page still shows no price.
- **Fair use:** 50 tailored resumes in 30 days, on top of the 3 a day.
- **`TAILOR_EMAILS` stays** and always counts as paying, so the owner never needs a row.
- **Revoking from the admin page ends only access given by hand.** Paid access from
  checkout is cancelled at the provider, which would otherwise keep charging.

## 2026-12-21: the same colours on every page

- Hamza liked the Review colours and asked for them across the app. Every page now uses the
  same pieces: a tinted panel for the main block of a screen (landing, sign-in, Start, the
  new-job note, Export's report, Account), coloured notes with their words (free analysis,
  "not available yet", "sent", "downloaded", "Saved"), profile sections as cards, and the
  application status coloured by where it stands. Delete account sits in a red-tinted card.

## 2026-12-20: more colour (Hamza's feedback on the live redesign)

- Hamza found the site too plain ("looks vibe coded") and asked for colour. The palette now
  adds state colours beside the accent: green for met or done, amber for what needs a look,
  red for missing or failed, and a light green tint for bars and grouped panels
  (`design/design-tokens.json`). This replaces "one ink colour, one accent" and "red only for
  removed text". Colour still never stands alone: every state also has a word.
- Each requirement under "What the post asks for" is its own card, coloured by its state.
- The lines "Our estimate, not an employer's score" and "Estimated. It reaches 100% only
  when the result is here" are removed at his request. The percentage still never shows
  100% before the result arrives.

## 2026-12-20: Review screen

- Analysis and Review are one screen at `/jobs/[id]`; the old `/jobs/[id]/review` address
  redirects there. The step bar's button reads "Next change (N left)" until every change is
  decided, then "Continue to export". "Skip to export" stays as a quiet link, since
  undecided changes are simply left out of the PDF.
- **Add to profile** (Hamza's request): a requirement the analysis marks missing or unclear
  can be added to the profile from Review, as a skill. The skill field starts with the
  requirement's words and the person edits it before adding, so nothing goes into the
  profile that they didn't type or confirm. The requirement then counts as met by that
  skill. Tailoring itself still never changes the profile.
- "Write new suggestions" asks first ("Keep this version" or "Replace it"), so choices and
  edits are never replaced without a warning.
- From 2026-12-20 Claude plans, builds and merges each redesign PR once CI passes, without
  asking first. It still asks before anything that costs money or that only Hamza can do.

## 2026-12-17: Phase 4 plan approved

- **Everything** on a tailored resume can be edited, not only the lines the AI rewrote. Edits
  stay on that version; the base profile is unchanged. Hand edits never raise the score.
- An accepted flagged change does not raise the score (confirms the proposal below).
- The PDF and the preview use the Gelasio font.
- The PDF takes contact details from the current profile, unless edited on the version.

## 2026-12-17: a score that moves during review (Phase 4)

- The review screen shows a second percentage: how much of what the job asks the resume
  **shows clearly**. It updates as each change is accepted or rejected.
- The tailoring call also says which requirements each change highlights. No extra Claude
  call; the figure is worked out in code from those and the user's decisions.
- The match percentage stays as it is: it measures the profile, which review does not change.
- Proposed, to confirm with the plan: an accepted change that is flagged does not raise it,
  so unproven claims are never rewarded.

## 2026-12-16: writing model, and closing Phase 3

- Tailoring is written by **Sonnet 5.5**. Opus 5.5 stays in the code but is no longer the
  default.
- The Phase 3 gate asked for 20 job posts on both models. **Fewer were run, and the owner
  accepted that as enough** to close the phase. The saved report (2026-12-14) covers one
  post on Sonnet only: all seven planted inflations were caught, the honest rewording
  passed, and one of four changes was flagged.
- So the two models were not compared on the same posts, and "no invented facts" is not
  shown across 20. Keep reading flags on real use; `LIVE=1 pnpm tailoring-eval` can still
  run the full set.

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

## 2026-12-19: redesign in Phase 5

- Phase 5 starts with a redesign, before billing (`PLAN.md`, section 6).
- One button to the next step on each screen.
- Waits show a loading bar with a large, bold, estimated percentage.
- Competitor designs are used as inspiration; mockups are approved before page code changes.

## 2026-12-19: redesign direction and mockups approved

- Analysis and Review become one step; a free user sees the analysis there, tailoring locked.
- One step bar with a single next button on every screen.
- New users start with PDF upload; typing stays as a quiet link.
- The screens in `design/mockups.html` are approved. Built one screen per PR.
- Until visitors can tailor, the landing page says suggested changes aren't available yet.
