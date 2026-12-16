# Contributing to ResumePro

Checked 2026-12-16 against `package.json`, `.env.example`, `lib/env.ts`,
`docker-compose.yml`, `vercel.json` and `.github/workflows/ci.yml`. Tables marked
AUTO-GENERATED are copied from those files; update them when those files change.

## Setup

You need Node 24 (`engines` in `package.json`), the pnpm version named in its
`packageManager` field, Docker (for the local Postgres 17) and git.

```bash
pnpm install                      # also runs prisma generate (postinstall)
cp .env.example .env.local        # then fill it in; .env.local is never committed
openssl rand -base64 32           # paste the output as BETTER_AUTH_SECRET
pnpm db:up                        # local Postgres on 127.0.0.1:5433
pnpm prisma migrate deploy        # apply the migrations to the local database
pnpm dev                          # http://localhost:3000
```

Leave the optional variables empty locally. Then the sign-in link is printed in the terminal,
Google sign-in is hidden, and resume import is unavailable (see `.env.example`).

The test databases (`resumepro_test`, `resumepro_e2e`) need no setup: the migrations that
run before the tests create them. The unit tests expect a name ending in `_test`, and
`pnpm e2e` refuses one that does not end in `_e2e` (`playwright.config.ts`).

**`pnpm e2e` deletes data:** it clears `usage_event` and its own `tailor-*@example.test`
users in the database named by `E2E_DATABASE_URL`. Never point it at data you need.

## Scripts

<!-- AUTO-GENERATED: from package.json "scripts" -->
| Script | Runs | Notes |
| --- | --- | --- |
| `pnpm dev` | `next dev` | Port 3000 |
| `pnpm build` | `next build` | On Vercel, the build runs `scripts/vercel-build.mjs` instead |
| `pnpm start` | `next start` | Serves a production build |
| `pnpm lint` | `eslint` | |
| `pnpm typecheck` | `next typegen && tsc --noEmit` | |
| `pnpm test` | `vitest run` | Needs the `_test` database; migrates it first |
| `pnpm test:coverage` | `vitest run --coverage` | Fails under 80% |
| `pnpm e2e` | `playwright test` | Desktop 1440px and mobile 390px. Starts its own app on port 3100 and a stand-in Claude API on 3101 |
| `pnpm accuracy` | `vitest run --config scripts/import-accuracy/vitest.config.ts` | Checks that resume import invents nothing. Stand-in by default; `LIVE=1` calls Claude and costs money |
| `pnpm tailoring-eval` | `vitest run --config scripts/tailoring-eval/vitest.config.ts` | Runs the job post test set. Writes `.eval/tailoring-*.md`. Stand-in by default; `LIVE=1` costs money |
| `pnpm db:up` | `docker compose up -d --wait db` | |
| `pnpm db:down` | `docker compose down` | Keeps the data volume |
| `postinstall` (automatic) | `prisma generate` | |
<!-- END AUTO-GENERATED -->

`pnpm accuracy` and `pnpm tailoring-eval` are not run in CI.

## Environment variables

Never commit real values. `.env*` is git-ignored except `.env.example`.

<!-- AUTO-GENERATED: from .env.example and lib/env.ts -->
| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | Always | Postgres URL. Local: as in `.env.example`. Live: Neon's pooled string |
| `BETTER_AUTH_SECRET` | Always, 32+ characters | Signs cookies. Make it with `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | Always | `http://localhost:3000` locally. `https://` on the live site |
| `DIRECT_URL` | Live build only | Neon's unpooled string, used for migrations. The build refuses it if missing or pooled |
| `GOOGLE_CLIENT_ID` | Live site | Empty locally hides Google sign-in |
| `GOOGLE_CLIENT_SECRET` | Live site | Pair with `GOOGLE_CLIENT_ID` |
| `RESEND_API_KEY` | Live site | Sends sign-in emails |
| `EMAIL_FROM` | Live site | Sender address for Resend |
| `ANTHROPIC_API_KEY` | Live site | Resume import and tailoring. Empty locally makes import unavailable |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Live site | Public key for the sign-in bot check. Empty locally turns it off |
| `TURNSTILE_SECRET_KEY` | Live site | Server key for the bot check |
| `CRON_SECRET` | Live site | Vercel sends it to the daily cleanup route |
| `FREE_RESUME_SECRET` | Live site, 32+ characters | Scrambles the address kept for the free resume. Changing it forgets who has used theirs |
| `TAILOR_EMAILS` | Optional | Comma-separated sign-in emails allowed to tailor. Empty means nobody |
<!-- END AUTO-GENERATED -->

Optional, for tests and test runs only: `TEST_DATABASE_URL`, `E2E_DATABASE_URL` (other
test databases), `ANTHROPIC_BASE_URL` (the end-to-end stand-in), and `LIVE`, `POSTS`,
`PROFILE`, `MODEL` (`scripts/tailoring-eval/`). With `LIVE=1` the script reads
`ANTHROPIC_API_KEY` from `.env.local`.

"Live site" variables are checked at startup in production (`instrumentation.ts`) and again
by the production build (`scripts/vercel-build.mjs`).

## Tests

- **Unit and integration:** `pnpm test`. Files are in `tests/`. Database tests share one
  database, so files run one at a time (`vitest.config.ts`). Migrations run before the first
  test (`tests/global-setup.ts`).
- **Coverage:** `pnpm test:coverage`. The gate is 80% for lines, functions, branches and
  statements. It counts `lib/**` (except `lib/utils.ts` and `lib/generated/`), `app/**/actions.ts` and the profile, cron and jobs routes.
- **End to end:** `pnpm e2e`. Files are in `e2e/`. A stand-in for the Claude API is in
  `e2e/claude-stand-in.mjs`. The tests run the development server, not the production build.
  Install the browser once with `pnpm exec playwright install chromium`. Add `--with-deps` if
  Linux is missing libraries; CI does this.
- **Write the failing test first,** then the smallest code that passes, then refactor.
  Use Arrange-Act-Assert.

## Continuous integration

`.github/workflows/ci.yml` runs on every push and on manual start. It installs with
`--frozen-lockfile`, then runs lint, typecheck, `test:coverage`, the build (with placeholder
values) and the end-to-end tests. A failed run keeps
`test-results/` and `.e2e/server.log`, if present, for 7 days.

## Pull request checklist

- [ ] One concern per branch and PR. Commit messages follow `type: description`
  (`feat`, `fix`, `docs`, `test`, `chore`, `refactor`, `perf`, `ci`).
- [ ] A failing test was written first for each change in behaviour. Coverage stays at 80% or more.
- [ ] `pnpm lint && pnpm typecheck && pnpm test:coverage && pnpm build && pnpm e2e` pass locally.
- [ ] `pnpm-lock.yaml` is committed with any `package.json` change. CI rejects a mismatch.
- [ ] A schema change has its migration in `prisma/migrations/` (from `pnpm prisma migrate dev`).
- [ ] Every new Claude call writes a `usage_event` row with its purpose, model, tokens and cost,
  and respects its daily limit.
- [ ] Every query on user data takes the signed-in user's id (`lib/db/`).
- [ ] No secrets, no `.env*` files, and no resume or job-post text in logs.
- [ ] Lint and TypeScript settings are not weakened to make errors go away.
- [ ] Authentication, payment, upload or prompt-input code has had a security review.
- [ ] The verification loop passes, and CI is green before the merge.
- [ ] The docs in `docs/` match the change (scripts, variables, routes, phase status).
