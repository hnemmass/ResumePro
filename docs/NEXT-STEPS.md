# Your next steps

Updated Dec 16, 2026. Checked against `origin/main` (931cf08) and this branch,
`docs/free-analysis-and-match-score` (2e0ae9d).

## Where we are

| Phase | State | Where it is recorded |
|---|---|---|
| 0. Brief and design | Done | `docs/PRODUCT-BRIEF.md`, `docs/design/` |
| 1. Foundation | Done, live at <https://resumepro.dev> | `.claude/plans/resumepro-v1.plan.md` |
| 2. Profile and import | Done, merged and live | PRs #6 to #9 on `main` |
| 3. Analysis and tailoring | Code merged up to PR #16. **Gate open.** | `.claude/plans/resumepro-v1-phase3.plan.md` |
| 4. Review and export | Not started | |
| 5. Billing and launch prep | Not started | |
| 6. Beta and first users | Not started | |

"Live" for Phases 1 and 2, and the Vercel and Neon settings, come from your reports. The
repository cannot show them.

**Phase 3 in detail**

- Done: job analysis (PRs #10 and #11), tailoring with the fact check and the "who may
  tailor" rule (PRs #13 to #15), and the 20-job test script (PR #16).
- Not done: the 20-job run. There is no 20-job report yet; only smaller runs
  are in `.eval/` (two live, one stand-in).
  The gate needs no invented fact in an unflagged change, and a writing model chosen.
- Not done: Task 10 (record the model and the real cost), Task 11 (one free analysis) and
  Task 12 (match percentage). Tasks 11 and 12 are planned only. The code still has the free
  first resume, and no match percentage is shown.

## Next, in this order

1. Next.js security patch (due Dec 15, still pending)
2. The Phase 3 gate: the 20-job run (you run it)
3. Build Task 11, then Task 12
4. Close Phase 3 with Task 10

### 1. Next.js security patch (pending)

- `main` (origin) and this branch are on Next.js 16.5.1.
- The 16.5.2 change is uncommitted in this checkout: `package.json`, `pnpm-lock.yaml` and
  `pnpm-workspace.yaml` are modified. The branch `chore/next-16-5-2` still has 16.5.1 in its
  commit.
- Type this in Claude Code:

```
Move the uncommitted Next.js 16.5.2 change onto branch chore/next-16-5-2 and change nothing else. Then run pnpm lint, pnpm typecheck, pnpm test:coverage, pnpm build and pnpm e2e, and show me the results. Do not commit until I say so.
```

- Before any commit: `to-do.md` is deleted in the working tree, and `.mcp.json`,
  `skills-lock.json`, `next.txt` and `.claude/skills/` are untracked. Decide what belongs in
  the commit, and check `.mcp.json` for secrets before adding it.
- Then type `/ecc:pr` to open the pull request. The Phase 3 plan says to start new work from
  `main` once the patch has shipped.

### 2. The Phase 3 gate: the 20-job run (you run it)

You collect the 20 job posts. The plan calls them the test set (Task 9).

1. Make a folder outside the project and save 20 job posts in it, one `.txt` file each:

```bash
mkdir -p "$HOME/resumepro-posts"
```

2. Optional: put a resume PDF outside the project, for example
   `"$HOME/resumepro-profile/resume.pdf"`. Without it, the made-up person is used.
3. Check the spend limit in the Anthropic Console. The plan estimates about $6 for the run.
4. Make sure the local database is up and its test database exists. See the one-time step in
   `docs/CONTRIBUTING.md`. Then, in a terminal:

```bash
cd ~/ResumePRO
pnpm db:up
LIVE=1 POSTS="$HOME/resumepro-posts" pnpm tailoring-eval
```

   To use your own resume, add `PROFILE="$HOME/resumepro-profile/resume.pdf"` before
   `pnpm`. To pay for one writing model only, add `MODEL=opus` or `MODEL=sonnet`. Run no
   tests while it runs, because they share its database.

5. The report is written after each call, to `.eval/tailoring-<date>.md` inside the project.
   The folder is git-ignored.
6. Type this in Claude Code:

```
Read the newest file in .eval/ and tell me: each planted inflation caught or missed, any unflagged change that invents a fact, and the cost and time per model. Change no code.
```

### 3. Build Tasks 11 and 12 (planned, not built)

The Phase 3 plan says to build these before Task 10 closes the phase. Plan each one first.

Type this, one task at a time:

```
/ecc:plan Task 11 of .claude/plans/resumepro-v1-phase3.plan.md only. Wait for my OK before any code.
```

Then type the same with `Task 12`. Claude writes the failing test first, as the testing rule
requires.

### 4. Close Phase 3 with Task 10

Only after the gate passes and you have chosen the model. Type:

```
Start task 10 of .claude/plans/resumepro-v1-phase3.plan.md. The model I chose is opus.
```

Replace `opus` with `sonnet` if that is your choice.

## Open items, not in the code yet

| Item | State | Checked in |
|---|---|---|
| Daily cap on sign-in emails | Not built. Today: at most 3 unused links per address, and 5 link requests a minute per client address | `lib/auth/auth.ts`, `lib/auth/link-request.ts` |
| Import under 5 minutes on the live site | Not recorded in the repo. Time one real import and note it in Task 10 of the Phase 2 plan | `.claude/plans/resumepro-v1-phase2.plan.md` |
| Firewall rule: 30 requests a minute on `/api/auth` | Recorded earlier. Set outside the repo, so check it in the dashboard | not verifiable here |
| Phase 1 review items (MEDIUM and LOW) | Still open | `.claude/plans/resumepro-v1.plan.md`, "Task 8 review" |
| Paging of the job list | Not built. The list stops at 100 | `lib/db/jobs.ts` |
| Ask five job seekers | Not started. This is the check in the brief | `docs/PRODUCT-BRIEF.md` |

## Restarting Claude Code

Do this between tasks, when a conversation gets long.

1. Type `/ecc:save-session`
2. Type `/exit`
3. In the terminal: `cd ~/ResumePRO && claude`
4. Type `/ecc:resume-session`

## Prompts to copy

| When | Type this |
|---|---|
| Next.js patch | the prompt in step 1 |
| Phase 3 gate read | the prompt in step 2 |
| Plan Task 11 | `/ecc:plan Task 11 of .claude/plans/resumepro-v1-phase3.plan.md only. Wait for my OK before any code.` |
| Plan Task 12 | `/ecc:plan Task 12 of .claude/plans/resumepro-v1-phase3.plan.md only. Wait for my OK before any code.` |
| Close Phase 3 | `Start task 10 of .claude/plans/resumepro-v1-phase3.plan.md. The model I chose is opus.` |
| Review (restart first, so it starts clean) | `/ecc:code-review` then `/ecc:security-review` then `/ecc:verification-loop` |
| Open a pull request | `/ecc:pr` |
| Check spending | `/ecc:cost-report` |

"Fact-Forcing Gate" errors are normal. It is an ECC hook that makes Claude explain an edit
before making it.

## Running the app yourself

Setup, scripts and the environment variables are in `docs/CONTRIBUTING.md`. Never paste a key
or secret into the chat. Put it in `.env.local` or in the Vercel settings.
