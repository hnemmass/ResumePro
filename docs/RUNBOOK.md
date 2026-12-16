# Runbook

Checked 2026-12-16 against `vercel.json`, `scripts/vercel-build.mjs`, `instrumentation.ts`,
`lib/env.ts`, `next.config.ts` and `app/api/cron/erase-quota-keys/route.ts`.

Vercel, Neon, Resend and Cloudflare settings are not in the repository. Where a step depends
on them, it says so. Check those in their dashboards.

## Deploy

What the repository does when a change reaches `main`:

1. Vercel deploys `main` only. Other branches get no deployment (`git.deploymentEnabled` in
   `vercel.json`).
2. Vercel runs the build command, `node scripts/vercel-build.mjs`.
   - Live build (`VERCEL_ENV=production`): checks the live-site variables, requires an
     unpooled `DIRECT_URL`, then runs `prisma generate`, `prisma migrate deploy` and
     `next build`.
   - A non-production build (only if created by hand, since other branches are not
     deployed) runs `prisma generate` and `next build`, and never migrates.
3. The order is checks, migration, then `next build`. A failure before the migration leaves
   the previous deployment and schema as they were. **If `next build` fails after the
   migration, the old code keeps running on the new schema.** Before merging a migration,
   make sure the current release works with it.

To deploy: merge the pull request into `main` after CI is green (see `CONTRIBUTING.md`). Then
open the deployment in the Vercel dashboard and check the build log for the migration output
and the build result.

## Checks after deploy

Run these from a terminal. They need no secrets.

```bash
# Front page loads, with the security headers from next.config.ts
curl -sI https://resumepro.dev/ | grep -i -E "^(HTTP|strict-transport-security|content-security-policy|x-content-type-options)"
```

Expect `HTTP/2 200`, a `strict-transport-security` header, `content-security-policy:
frame-ancestors 'none'` and `x-content-type-options: nosniff`.

```bash
# The cleanup route refuses a request without the secret
curl -s -o /dev/null -w "%{http_code}\n" https://resumepro.dev/api/cron/erase-quota-keys
```

Expect `401`.

```bash
# The www host redirects to the bare domain
curl -sI https://www.resumepro.dev/ | grep -i -E "^(HTTP|location)"
```

Expect a permanent redirect to `https://resumepro.dev/`.

Then, in a browser:

- Sign in at <https://resumepro.dev/sign-in> with your own email. Open the link, confirm on the
  confirm page, check that Applications loads, then sign out.
- Sign in with Google.
- The sign-in email form shows the Turnstile bot check. The repository does not show the
  widget's settings, so this is a visual check only.
- Only if the import changed: upload one made-up PDF. It costs about $0.002.
- Only if tailoring changed: run one tailoring with an allowlisted account. It costs about
  $0.09 to $0.18. Both costs are estimates from `PLAN.md`; check the `usage_event` row.
- In the Vercel dashboard, check that the daily cron (03:00 UTC, `vercel.json`) ran with a 200
  response. The route returns `{"success": true}` when all erasures work.

## Common issues

| Symptom | Cause, from the code | What to do |
| --- | --- | --- |
| Build fails: `Missing or invalid environment variables: NAME` | `assertProductionEnv` or `parseEnv` (`lib/env.ts`). The message gives names, never values | Add the named variable in Vercel for Production, then redeploy |
| Build fails: `DIRECT_URL must be set to the unpooled connection string` | `DIRECT_URL` is missing, or its host contains `-pooler` | Copy Neon's direct (unpooled) string into `DIRECT_URL` |
| Build or start fails on `BETTER_AUTH_URL` | The live URL is not `https://` | Set `BETTER_AUTH_URL=https://resumepro.dev` |
| Sign-in email never arrives, and the page says it was sent | Over the limit, the same answer is given. Limits: 3 unused links per address, 5 link requests a minute per client address (`lib/auth/link-request.ts`, `lib/auth/auth.ts`) | Wait a few minutes. Check the Resend log. Check the sender domain there (not verifiable from the repository) |
| Tailoring says it is not available (503) | `ANTHROPIC_API_KEY` is missing | Set it in Vercel and redeploy |
| "You've used your 3 tailorings in the last 24 hours" | The per-person limit, 3 in 24 hours (`lib/ai/tailoring.ts`) | Wait. Changing it is a code change |
| "Tailoring has reached its daily limit for everyone" | The app limit, 30 in 24 hours. Logs `app usage limit reached` | Wait, or raise `appMax` in `lib/ai/tailoring.ts` after checking real demand |
| Logs: `app usage near its limit` | Usage has passed 80% of an app limit (`lib/db/usage.ts`) | Watch it. It is a warning, not a failure |
| "A tailoring is already being written" (409) | Another run for the same person is still going. A run may take up to 300 seconds | Wait, then reload |
| "We couldn't tailor your resume. Try again." (502) | Model failure or an unreadable reply | Each attempt writes a `usage_event` row; one that failed before the API started has cost 0. Check there |
| Rewrites show "Not checked against your profile. Read it closely." | The fact check call failed (`lib/ai/fact-check.ts`). This is by design | Read them before accepting. Tailoring again uses one of the 3 daily runs |
| "Tailoring isn't available yet." (403) | The account is not in `TAILOR_EMAILS`, or its email is not verified (`lib/tailoring/access.ts`) | Add the address in Vercel and redeploy |
| Tailoring returns 422 | The reply was refused, cut off or too long, or the input is over the limits | Read the message shown; see the tailor route |
| "Too many tries. Wait a minute" (429) | Requests came too fast (tailor route) | Wait a minute |
| Cron returns `500` with `{"success": false}` | An erasure failed. Logs say `expired quota keys not erased`, `expired free resume records not erased` or `expired sign-in records not erased` | The next run retries. Check the logs and the database if it keeps failing |
| Cron returns `401` | The request lacks `CRON_SECRET`, or it does not match Vercel's | Check `CRON_SECRET` in Vercel for Production |
| Local `pnpm test` fails before any test runs | The local database is not up | `pnpm db:up` |
| Local `pnpm e2e` refuses to start: database name must end in `_e2e` | `E2E_DATABASE_URL` points elsewhere | Use a database named `resumepro_e2e` |

## Rollback

**Code, quickest.** In the Vercel dashboard, open the last good Production deployment and
roll back to it. The repository does not configure this, so check the current button name in
the dashboard.

**Code, lasting.** Revert the merge commit on a branch with `git revert -m 1 <merge-sha>`,
open a pull request, and merge it. Merging to `main` deploys again.

**Database.** Migrations run forward only. The repository has no down migrations: every file
in `prisma/migrations/` moves the schema forward. Rolling back code does not undo a migration.
Before reverting a release that added a migration, check that the older code still runs against
the newer schema. For data recovery, use Neon's branch or point-in-time restore. That is not in
the repository; check it in the Neon dashboard before any destructive change.

**Variables.** Vercel applies a changed variable to new deployments only, so redeploy after a
change. Two changes have consequences, stated in `.env.example`:

- Changing `FREE_RESUME_SECRET` makes the free-resume record stop matching, so anyone can use
  the free resume again.
- Changing `BETTER_AUTH_SECRET` should make existing sessions stop working, because the
  secret signs cookies. `.env.example` also says it encrypts Google tokens, so expect those
  to need reconnecting too. It also keys the record of deleted accounts' usage
  (`lib/db/usage.ts`), so their limits start again. Not tested here.

**Exposed secret.** Rotate it first, then review the rest of the code for similar leaks, as the
security rule requires. Never paste a secret into a chat or a commit.
