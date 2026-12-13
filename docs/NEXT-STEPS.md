# Your next steps

Updated Dec 13, 2026.

## Where we are

Phase 0 (brief and design) is done. Phase 1 (foundation) is in progress on the branch
`chore/phase-1-deploy`.

| Task | What | State |
|---|---|---|
| 1 | App scaffold | Done |
| 2 | Tests and startup checks | Done |
| 3 | Database | Done |
| 4 | Sign-in | Done. Checking Google by hand needs step A |
| 5 | Screens and account deletion | Done |
| 6 | Automatic checks on GitHub | Done |
| 7 | Put it online | In progress. See "Go live" |
| 8 | Final review | Claude |

Phase 1 is finished when sign up, log in and log out work on the live address.

## Go live (task 7)

1. **Code:** push `chore/phase-1-deploy`, wait for a green run, merge into `main`.
2. **Domain:** buy one. With Cloudflare DNS, keep records "DNS only" (no proxy): the
   sign-in rate limit needs the visitor's address straight from Vercel.
3. **Neon:** Postgres 17 in AWS Frankfurt. Copy the pooled and the unpooled strings.
4. **Resend:** verify the domain, then create an API key.
5. **Google:** add origin `https://<domain>` and redirect
   `https://<domain>/api/auth/callback/google`.
6. **Vercel:** import the repository with these variables, Production only:

| Name | Value |
|---|---|
| `DATABASE_URL` | Neon pooled string |
| `DIRECT_URL` | Neon unpooled string |
| `BETTER_AUTH_SECRET` | New: `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | `https://<domain>` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | From Google |
| `RESEND_API_KEY` | From Resend |
| `EMAIL_FROM` | `ResumePro <signin@<domain>>` |
| `ENABLE_EXPERIMENTAL_COREPACK` | `1` |

7. **Domain in Vercel:** Settings, Domains. Redirect other addresses to the main one.
8. **Firewall:** one rate limit rule, path starts with `/api/auth`, 30 requests per 60
   seconds per IP.
9. **Check by hand:** Google and email sign-up, sign out, sign in, delete account.

Before open sales: add a daily cap on sign-in emails; many addresses can still use up
the Resend quota.

## Restarting Claude Code

Do this between tasks, when a conversation gets long.

1. Type `/ecc:save-session`
2. Type `/exit`
3. In the terminal: `cd ~/ResumePRO && claude`
4. Type `/ecc:resume-session`

## Prompts to copy

| When | Type this |
|---|---|
| Sign-in | `Start task 4 of .claude/plans/resumepro-v1.plan.md with ecc:tdd-workflow` |
| Screens | `Start task 5 of .claude/plans/resumepro-v1.plan.md with ecc:tdd-workflow` |
| CI | `Start task 6 of the plan. My GitHub repository is set up.` |
| Deploy | `Start task 7 of the plan. Walk me through Neon and Vercel.` |
| Review (restart first, so it starts clean) | `/ecc:code-review` then `/ecc:security-review` then `/ecc:verification-loop` |
| Open a pull request | `/ecc:pr` |
| Start Phase 2 | `/ecc:plan .claude/prds/resumepro-v1.prd.md` |
| Check spending | `/ecc:cost-report` |

"Fact-Forcing Gate" errors are normal. It is an ECC hook that makes Claude explain an edit
before making it.

## Your steps

Never paste a key or secret into the chat. Put them in `.env.local` (open it with
`nano .env.local`) or in the Vercel settings.

### A. Google sign-in (before checking task 4)

1. Go to <https://console.cloud.google.com>, create a project named ResumePro.
2. Set up the consent screen: user type External, and add your own email as a test user.
3. Create an OAuth client of type Web application.
4. Authorised JavaScript origin: `http://localhost:3000`
5. Authorised redirect URI: `http://localhost:3000/api/auth/callback/google`
6. Run `openssl rand -base64 32` to make a secret, then add to `.env.local` (the app no
   longer starts without the last two):

```
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=http://localhost:3000
```

### B. Browser for tests (once, before task 5)

```bash
sudo npx playwright install-deps chromium
```

### C. GitHub (before task 6)

```bash
sudo apt install gh
gh auth login
cd ~/ResumePRO && gh repo create resumepro --private --source=. --remote=origin
```

This creates an empty private repository. It does not upload your code; Claude asks first.

### D. Neon, the live database (before task 7)

Create a project at <https://neon.com> with Postgres 17. From "Connect", copy two strings:
the pooled one (`DATABASE_URL`) and the direct one (`DIRECT_URL`).

### E. Resend, the sign-in emails (before task 7)

Create an account at <https://resend.com> and an API key. If you own a domain, verify it
there. Without one, expect emails to reach only your own address.

### F. Vercel, hosting (before task 7)

Create an account at <https://vercel.com> with your GitHub login. Claude tells you which
settings to add. Afterwards, add the live address to the Google client (steps A4 and A5).

### Also on your list

- **Dec 15:** ask Claude to apply the Next.js security patch.
- **Any time, and important:** ask five job seekers for their resume and a job post, tailor
  each by hand, and see whether at least three would use it again. See
  `PRODUCT-BRIEF.md`.

## Running the app yourself

```bash
pnpm db:up     # local database
pnpm dev       # http://localhost:3000
pnpm test      # tests
pnpm e2e       # browser tests (stop `pnpm dev` first)
pnpm db:down   # stop the database
```
