# Your next steps

Updated Dec 21, 2026, after the paywall and admin page (Phase 5, part 2).

## Where we are

Phases 1 to 4 are finished and live at <https://resumepro.dev>. The redesign, the first part
of Phase 5, is finished too: every screen in `docs/design/mockups.html` is built.

| Screen | Pull request |
|---|---|
| Landing page | #29 |
| Start, with its wait | #30 |
| Marked sample resume | #31 |
| Profile | #32 |
| Job | #33 |
| Review (analysis and changes on one screen), with Add to profile | #34 |
| Change marks on the resume page | #35 |
| Export | #36 |
| Applications, and one navigation on every screen | #37 |
| Account | #38 |

How the redesign was decided is in `docs/DECISIONS.md` (2026-12-19 and 2026-12-20).

## Next

Phase 5, part 2 (`docs/PLAN.md`, section 6) has started. Built and merged, at no cost:

| Piece | Pull request |
|---|---|
| Paywall: paid access, `/upgrade` screen, fair use of 50 tailored resumes in 30 days | #41 |
| Admin page at `/admin` | #43 |

**To open the admin page:** add `ADMIN_EMAILS` with your sign-in email in `deploy/app.env` on
the server, then run `deploy/scripts/deploy.sh` (`docs/deploy.md`). Without it, `/admin` answers "not found" to everyone.
From the admin page you can give someone the paid plan by hand (1 month, 3 months or no end)
and end it again.

**Your choices, before payment opens.** Each costs money or opens an account:

1. Checkout: Whop (the plan) or your Paddle seller account. Claude then writes the adapter in
   `lib/billing/checkout.ts`.
2. Hosting: decided. ResumePro runs on the Hetzner server it shares with Billing Watchdog
   (`docs/deploy.md`). After each merge, deploy on the server with
   `cd /opt/resumepro && git pull --ff-only && deploy/scripts/deploy.sh`.
3. The price shown on the landing page. The upgrade screen uses $12 a month or $29 for
   3 months until you change it.

When checkout is added, Claude also: cancels the subscription when an account is deleted,
raises the app-wide limit of 30 tailorings a day, and adds the provider to the privacy page
(listed at the top of `lib/billing/checkout.ts`).

Before open sales: add a daily cap on sign-in emails; many addresses can still use up the
Resend quota.

**Any time, and important:** ask five job seekers for their resume and a job post, tailor
each one, and see whether at least three would use it again. See `PRODUCT-BRIEF.md`.

## Working with Claude

On your laptop, between tasks, when a conversation gets long:

1. Type `/ecc:save-session`
2. Type `/exit`
3. In the terminal: `cd ~/ResumePRO && claude`
4. Type `/ecc:resume-session`

| When | Type this |
|---|---|
| Plan a feature | `/ecc:plan` |
| Review, in a fresh conversation | `/ecc:code-review` then `/ecc:security-review` then `/ecc:verification-loop` |
| Open a pull request | `/ecc:pr` |
| Check spending | `/ecc:cost-report` |

Never paste a key or secret into the chat. Put them in `.env.local`, or on the server in `deploy/app.env`.

The live setup: domain `resumepro.dev` (Cloudflare DNS, DNS only) on the Hetzner server in
Helsinki, in `/opt/resumepro`, with its own Postgres 17 and nightly backups at 02:30 UTC in
`/var/backups/resumepro`. The Neon project `resumepro-prod` holds an old copy until deleted.

## Running the app yourself

```bash
pnpm db:up     # local database
pnpm dev       # http://localhost:3000
pnpm test      # tests
pnpm e2e       # browser tests (stop `pnpm dev` first)
pnpm db:down   # stop the database
```
