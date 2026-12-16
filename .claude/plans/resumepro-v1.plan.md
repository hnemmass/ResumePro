# Plan: ResumePro Phase 1, Foundation

**Source PRD**: `.claude/prds/resumepro-v1.prd.md`
**Selected Milestone**: 1, Foundation
**Complexity**: Medium
**Status**: APPROVED 2026-12-12, with the recommendation on all four decisions.

## Summary

Build an empty but deployable app: sign up, log in, log out and delete account, with the v1
database schema, tests and CI. **Gate:** sign up, log in and log out work on the live URL,
and CI is green.

## Decisions needed before starting

| # | Question | Recommendation |
|---|---|---|
| 1 | Auth.js or Better Auth? | **Better Auth** (1.7.30 today). `CLAUDE.md` says Auth.js, but its maintainers now recommend Better Auth for new projects and v5 is still beta. It covers Google, email link and Prisma |
| 2 | Who sends the sign-in email? | **Resend** (new service) |
| 3 | Do you own a domain? | Likely needed to email links to anyone but yourself; check at setup |
| 4 | Delete account in Phase 1? | **Yes.** It is small and proves the delete cascade early |

Sources for decision 1: [announcement](https://github.com/nextauthjs/next-auth/discussions/13252),
[authjs.dev](https://authjs.dev/). If you keep Auth.js, task 4 uses `next-auth@5.0.0-beta.32`.

## What you need to set up

| What | When | Notes |
|---|---|---|
| Google OAuth client | Before task 4 | Redirect URLs for localhost and the live URL |
| GitHub repository | Before task 6 | The project has no remote and `gh` is not installed |
| Neon project | Before task 7 | Connection strings go in Vercel |
| Vercel account | Before task 7 | Hobby plan |
| Resend API key | Before task 7 | Local development prints the link instead |

Put secrets in `.env.local` or the Vercel settings, not in the chat.

## Patterns to Mirror

None: the repository has no code. Phase 1 sets these conventions:

| Category | Convention |
|---|---|
| Naming | `kebab-case.ts` files, `PascalCase` components and types |
| Errors | Typed results from server actions; details logged on the server, plain message to the user |
| Logging | One `lib/log.ts`; never log tokens, sign-in links or resume text |
| Data access | Only `lib/db/`; every query on user data takes the signed-in user id |
| Tests | Vitest in `tests/`, Playwright in `e2e/`, Arrange-Act-Assert |

## Versions

| Package | Version | Note |
|---|---|---|
| Next.js | 16.5.1 | Patch 16.5.2 was due Dec 15. Still pending on 2026-12-16: `origin/main` is on 16.5.1 |
| Prisma | 7.10.x, pinned | npm's `latest` tag for `prisma` currently points at 8.0.0-rc.43 |
| TypeScript, ESLint | What `create-next-app` pins | Do not jump ahead of what Next.js supports |
| Node, pnpm | 24, 12 | Installed |

## Files to Change

| File | Action | Why |
|---|---|---|
| `package.json`, `tsconfig.json`, `next.config.ts`, lint config | CREATE | Scaffold, strict mode, security headers |
| `.gitignore`, `.env.example` | CREATE | Keep `.env*` out of git, list required variables |
| `lib/env.ts`, `lib/log.ts` | CREATE | Fail at startup on a missing secret |
| `prisma/schema.prisma`, `prisma/migrations/` | CREATE | v1 schema |
| `lib/db/` | CREATE | Client and user-scoped queries |
| `lib/auth/` | CREATE | Auth config, `requireUser()`, email sender |
| `app/api/auth/[...all]/route.ts` | CREATE | Auth handler |
| `app/sign-in/`, `app/account/`, `app/applications/` | CREATE | Screens 2 and 10, and an empty screen 8 to land on |
| `app/globals.css`, `components/ui/` | CREATE | Design tokens, Inter, shadcn components |
| `tests/`, `e2e/`, `.github/workflows/ci.yml` | CREATE | Tests and CI |
| `CLAUDE.md`, `docs/PLAN.md`, `docs/DECISIONS.md` | UPDATE | Only if the auth choice changes |

## Schema

| Table | Holds | Note |
|---|---|---|
| `user`, `session`, `account`, `verification` | Auth library's tables | Database sessions |
| `profile` | One per user: a JSON document, schema version | Checked with Zod; every entry and bullet has a stable id |
| `job` | Pasted post, title, company, analysis, status | Status drives the applications list |
| `tailored_resume` | Job, profile snapshot, result, model | Snapshot keeps the base profile untouched and source lines stable |
| `change` | Before, after, reason, source id, flag, decision | Decision: pending, accepted, rejected |
| `usage_event` | User, model, input, output and cache tokens, cost | Required by the hard rules |

The profile is JSON instead of a table per section: it is read and saved whole, and the
stable ids give each change its source line. Deleting a user cascades to every table.
Billing tables wait for Phase 5.

## Tasks

Each task with behaviour starts with a failing test. One commit per task.

### Task 1: Scaffold
- **Action**: Run `create-next-app` in a temporary folder and copy it in, since this folder is not empty. Add Tailwind, shadcn/ui, tokens from `docs/design/design-tokens.json`, `.gitignore`, the scripts in `CLAUDE.md`.
- **Validate**: `pnpm lint && pnpm typecheck && pnpm build`

### Task 2: Environment and tests
- **Action**: Vitest with coverage, Playwright, `lib/env.ts`, `lib/log.ts`, local Postgres in Docker.
- **Validate**: `pnpm test`, including a test that a missing variable stops startup

### Task 3: Schema
- **Action**: Write the schema and first migration; Zod schema for the profile. Review with database-reviewer.
- **Validate**: `pnpm prisma migrate dev`; tests that deleting a user leaves no rows and one user cannot read another's data

### Task 4: Authentication
- **Action**: Google and email link; database-backed rate limit on link requests; `requireUser()` checked in server code, not only in `proxy.ts`. The print-the-link sender is refused in production.
- **Validate**: Integration tests for expired and reused links, rate limit, and signed-out access

### Task 5: Screens and account deletion
- **Action**: Sign in, account, empty applications page, matching `docs/design/screens.html`, with the states in `user-flow.md`.
- **Validate**: Playwright: sign up by link, log out, log in, delete account, at 1440px and 390px

### Task 6: CI
- **Action**: GitHub Actions with a Postgres service: install, lint, typecheck, test with coverage, build, Playwright. Push needs your OK.
- **Validate**: Green run on GitHub

### Task 7: Deploy
- **Action**: Vercel Hobby and Neon; migrations run on deploy. Deploy needs your OK.
- **Validate**: By hand on the live URL: Google and email sign-up, log out, log in

### Task 8: Review
- **Action**: `/code-review`, security review of auth and data access, verification-loop. Fix CRITICAL and HIGH findings.
- **Validate**: verification-loop PASS

## Carried over from the database review (2026-12-12)

Tasks 1 to 3 are done. Open items:

- **Task 4 or 5:** `deleteUser` must also delete the user's unused sign-in link rows in
  `verification`, which hold their email. Done in code: `lib/db/account.ts` deletes them.
  Test against rows the library really writes (not yet verified).
- **Task 7:** fail the deploy migration when `DIRECT_URL` is missing on Vercel, rather than
  falling back to the pooled string. Done in code: `scripts/vercel-build.mjs` refuses a
  missing or pooled `DIRECT_URL`.
- **Phase 4:** `listJobs` stops at 100; add paging before building the applications list.

## Carried over from the sign-in security review (2026-12-12)

- **Task 5:** the emailed link must open a confirm page whose button calls verify, not sign in
  on a bare GET. It warns if someone else is already signed in, and signed-in screens show the
  address. This stops a link sent by an attacker from silently switching accounts, and stops
  mail scanners from using up the link.
- **Task 7:** confirm Vercel overwrites `x-forwarded-for` with a single client address (the rate
  limit reads it), and consider a firewall cap on `/api/auth/*`.
  The three-link limit per address counts before it creates, so simultaneous requests from
  many addresses can exceed it; the firewall cap is what bounds that.
- **Next Prisma update:** `pnpm audit` reports a high-severity ReDoS in `effect` through
  `prisma > @prisma/config`; no request reaches it.

## Task 8 review (2026-12-13)

Code and security reviews of all of Phase 1 at `4f4eab6`: no CRITICAL, one HIGH.

**Fixed** (`fix/sign-in-email-block`): `/sign-in/social` stored a caller's
`additionalData` in `verification`, and those rows counted toward an address's link limit.
The field is now refused and only `magic-link:` rows are counted.

**Open, MEDIUM:**

- People are signed out 7 days after signing in, however often they return: server
  components cannot renew the cookie (`lib/auth/require-user.ts`).
- A stale or expired Google callback shows the library's error page; set
  `onAPIError.errorURL` (`lib/auth/auth.ts`).
- No test that deleting an `a_b` address removes its own unused link
  (`lib/db/verification.ts`).
- No daily cap on sign-in emails (also listed below).

**Open, LOW:**

- A malformed `DIRECT_URL` prints the password in the build log
  (`scripts/vercel-build.mjs`).
- The sign-in token is in a query string; check what Vercel's request logs keep.
- Focus is lost after "Use a different email" and while an account is deleting.
- Browser tests only run the dev server, never the production build.
- The verified-email test checks the setting, and the deletion rollback is untested.
- Confirm on the live site that `x-forwarded-for` holds a single address.

## Validation

```bash
pnpm lint && pnpm typecheck && pnpm test --coverage && pnpm build && pnpm e2e
```

## Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Sign-in email reaches only you without a domain | High | Decision 3; Google sign-in works meanwhile |
| Google cannot be tested automatically | High | Manual check in task 7; automate the email link path |
| Playwright needs system libraries here | High | Run `sudo npx playwright install-deps chromium` once |
| The security patch changes behaviour | Low | Upgrade on Dec 15 and rerun CI |
| Profile JSON proves awkward to query | Low | Schema version allows a later migration |

## Acceptance

- [x] Sign up, log in and log out work on the live URL
- [x] CI is green, coverage 80% or more
- [x] A user cannot reach another user's data
- [x] Deleting an account removes all its rows
- [x] No secrets in the repository
