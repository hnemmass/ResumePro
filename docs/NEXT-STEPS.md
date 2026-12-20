# Your next steps

Updated Dec 20, 2026, after the redesign (Phase 5, part 1).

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

Phase 5, part 2 (`docs/PLAN.md`, section 6): Whop checkout, the paywall and fair-use cap, an
admin page, the price on the landing page, and the move to Vercel Pro. Each of these costs
money or opens an account, so Claude asks you before starting them.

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

Never paste a key or secret into the chat. Put them in `.env.local` or in the Vercel settings.

The live setup: domain `resumepro.dev` (Cloudflare DNS), Vercel project `resumepro`, database
Neon `resumepro-prod` (Frankfurt, Postgres 17).

## Running the app yourself

```bash
pnpm db:up     # local database
pnpm dev       # http://localhost:3000
pnpm test      # tests
pnpm e2e       # browser tests (stop `pnpm dev` first)
pnpm db:down   # stop the database
```
