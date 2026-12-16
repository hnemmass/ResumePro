# Plan: ResumePro Phase 3, Job analysis and tailoring

**Source PRD**: `.claude/prds/resumepro-v1.prd.md`
**Selected Milestone**: 3, Analysis and tailoring
**Complexity**: Large
**Status**: APPROVED 2026-12-14, with the recommendation on all four decisions. PR A (tasks 1 to 3) built 2026-12-14; the form uses a server action, not an API route. PR B (tasks 4 to 8) built 2026-12-14; task 8 adds one tailoring at a time per person.
**Update 2026-12-16:** PR A is merged as PRs #10 and #11, PR B as #13 to #15, and PR C (the task 9 script, `feat/tailoring-eval`) as #16 on `origin/main`. Not done: the live 20-job run (no 20-job report yet; `.eval/` holds only smaller runs), task 10, and tasks 11 and 12. The free-resume record is built (task 7), but the tailor route passes `usesFreeResume: false` and only `TAILOR_EMAILS` may tailor; task 11 replaces it.

## Summary

A user pastes a job post, sees which requirements their profile meets or misses, and gets a
tailored version saved under that job. Every change carries a reason, its source lines and a
flag when something is not in the profile. **Gate** (`PLAN.md`): a 20-job test set passes with
no invented facts, and Opus 5.5 or Sonnet 5.5 is chosen from the results.

Accept and reject, inline editing and PDF export are Phase 4. Payment is Phase 5.

## Decisions needed before starting

| # | Question | Recommendation |
|---|---|---|
| 1 | Who can tailor before Phase 4? `main` is live, and without export a user would spend their free resume on something they cannot download | **Only emails in `TAILOR_EMAILS`** (yours), with no free-resume limit for them. Analysis is open to everyone |
| 2 | Daily limits | **Analysis 10 per person, 200 for the app. Tailoring 3 per person, 30 for the app** (about $5 a day at the very worst on Opus) |
| 3 | When a safety filter wrongly declines a tailoring, retry it on another Claude model? (an API beta) | **Yes**: Opus 5.5 to Opus 4.8, Sonnet 5.5 to Sonnet 5. Each attempt is costed |
| 4 | Prompt caching, which `PLAN.md` lists | **Not yet.** Writing the cache costs 25% extra and it expires in minutes, so at low traffic it loses money |

## What you need to set up

| What | When | Notes |
|---|---|---|
| 20 real job posts | Task 9 | Save each as a text file; the folder stays out of git |
| `TAILOR_EMAILS` in Vercel | Before merging PR B | Your sign-in email |
| `FREE_RESUME_SECRET` in Vercel | Before merging PR B | A new random value, never reused from elsewhere |
| About $6 of API credit | Task 9 | 20 posts on both models, estimated |

## Patterns to Mirror

| Category | Source | Pattern |
|---|---|---|
| Naming | `lib/ai/import.ts:25`, `:93` | One file per job: limits and prompt as constants, `xxxParams()`, one exported function |
| AI calls | `lib/ai/client.ts:137`, `:160` | Count tokens first, then `callClaude`; it reserves, records and maps failures |
| Structured output | `lib/ai/import.ts:52` | Closed Zod shape, lengths checked after, server assigns ids |
| Errors | `app/api/profile/import/route.ts:33`, `:103` | `AiFailure` to status and plain message; check user, `Origin`, owner header |
| Logging | `lib/log.ts:33` | Ids, names and status only; never post or resume text |
| Data access | `lib/db/jobs.ts:15`, `lib/db/usage.ts:115` | Every query takes `userId`; limits held under an advisory lock |
| Server actions | `app/account/actions.ts:17` | `requireUser()` first, id from the session |
| Pages | `app/applications/page.tsx:32` | Server component in `<Suspense>` with placeholder rows |
| Tests | `tests/ai-import.test.ts`, `tests/factories.ts`, `e2e/claude-stand-in.mjs` | Mocked client, real test database, stand-in API for Playwright |
| Evaluation | `scripts/import-accuracy/` | Stand-in by default, `LIVE=1` pays |

`AGENTS.md`: read the matching guide in `node_modules/next/dist/docs/` before writing code.

## Design

**Screens** (`docs/design/screens.html` 4, 5, 8): New job (paste) → Analysis → a **read-only**
list of changes. Phase 4 turns that list into the review screen.

**Analysis** (Haiku 5.5). Returns title, company, `isJobPost`, and requirements, each
must-have or nice-to-have, `met`, `missing` or `unclear`, with profile source ids. The server
drops ids that do not exist; `met` with no real source becomes `unclear`. No match score.

**What tailoring can change.** The reply schema has room only for:
- a rewrite of the summary or of one bullet, with its source ids and a reason;
- a new order, or a shorter list, of bullet ids, skill ids and project ids, with a reason.

It has no field for a name, title, company, date, qualification or new skill, so those cannot
be invented. Jobs stay in their order. Contact details are not sent to the model.

**Fact check**, in two layers:
1. Code, free and repeatable: any number, or any capitalised name or tool, in the new text but
   not in its source lines is flagged.
2. Haiku 5.5: inflated scope or seniority ("helped with" to "led"), and new claims in words.

Layer 1 cannot see three things, so layer 2 must be told to check them and task 9 must plant
each: a tool written in lowercase ("kubernetes"), a number that now counts something else
("team of 4" to "4 releases"), and a summary that moves an achievement to another job.

If layer 2 fails, every rewrite is flagged "not checked". A flagged change is never accepted
in bulk.

**Untrusted text.** Instructions stay in the system prompt. The post and the profile go in
the user turn inside marked blocks. No tools. The post is never rendered as HTML.

**Storage.** `tailored_resume` keeps a snapshot of the profile; the base profile is not
written. Migration: `change` gains `kind` and `targetId`, so Phase 4 can apply one accepted
change; add `free_resume` (scrambled email, date).

**Models and cost.** `pricing.ts` gains Sonnet 5.5, Opus 5.5 and the two fallbacks. Effort
`medium` on both writing models, adaptive thinking. Calls stream on the server to avoid
timeouts; the screen shows a waiting state. Streaming changes onto the screen is Phase 4.

**Free first resume** (`DECISIONS.md`): once per person, recorded only when a tailoring
succeeds, checked under the same lock as the usage limit, erased after 24 months by the
existing cron, and stated in a short `/privacy` page.

## Files to Change

| File | Action | Why |
|---|---|---|
| `prisma/schema.prisma` + migration | UPDATE | `change.kind`, `change.targetId`, `free_resume` |
| `lib/job/{schema,post}.ts` | CREATE | Analysis shape, post length rules |
| `lib/tailoring/{schema,changes,fact-rules}.ts` | CREATE | Pure functions: reply to changes, code check |
| `lib/ai/{analysis,tailoring,fact-check}.ts` | CREATE | The three calls |
| `lib/ai/{client,pricing}.ts` | UPDATE | Streaming, longer timeout, new models, fallback attempts |
| `lib/db/{jobs,resumes,usage}.ts`, `lib/db/free-resume.ts` | UPDATE / CREATE | Writes, new purposes, free record |
| `lib/env.ts`, `.env.example` | UPDATE | `TAILOR_EMAILS`, `FREE_RESUME_SECRET` |
| `app/jobs/new/`, `app/jobs/[id]/`, `app/api/jobs/` | CREATE | Paste, analysis, tailor, change list |
| `app/applications/page.tsx` | UPDATE | Enable "New job", list jobs |
| `app/privacy/page.tsx`, `app/api/cron/erase-quota-keys/route.ts` | CREATE / UPDATE | Privacy text, 24-month erase |
| `vercel.json` | Not changed | Tailoring's duration is the `maxDuration` export in the tailor route (task 8) |
| `scripts/tailoring-eval/`, `package.json`, `.gitignore` | CREATE / UPDATE | 20-job test set |
| `tests/`, `e2e/`, `e2e/claude-stand-in.mjs` | CREATE / UPDATE | Tests |

## Tasks

Start from `origin/main`, after the Next.js patch has shipped on its own branch. Each task
with behaviour starts with a failing test, one commit per task, pushed once checked.

### PR A, `feat/job-analysis`: safe to go live

#### Task 1: Job post and analysis rules
- **Action**: Schemas, post limits (200 to 20,000 characters), source id cleanup.
- **Mirror**: `lib/profile/schema.ts`
- **Validate**: `pnpm test`

#### Task 2: Analysis call
- **Action**: `lib/ai/analysis.ts`, the `analysis` usage purpose and its limit.
- **Mirror**: `lib/ai/import.ts`
- **Validate**: Tests: not a job post, made-up source id, limit reached, injected instruction in the post

#### Task 3: New job and analysis screens
- **Action**: Routes, screens 4 and 5 with their states from `docs/design/user-flow.md`, job list on Applications.
- **Mirror**: `app/api/profile/import/route.ts`, `app/applications/page.tsx`
- **Validate**: Tests for signed-out and another user's job; Playwright paste to analysis, keyboard only, 390px. Code and security review, verification-loop, open PR A

### PR B, `feat/tailoring`: tailoring behind `TAILOR_EMAILS`

#### Task 4: Changes and the code check
- **Action**: Migration; turn a reply into changes; layer 1 of the fact check.
- **Validate**: Tests: unknown ids refused, snapshot and base profile untouched, new number and new tool flagged, a reorder is not flagged

#### Task 5: Models, cost and streaming
- **Action**: Pricing for the new models, streamed calls, fallback attempts each costed.
- **Mirror**: `tests/ai-pricing.test.ts`, `tests/ai-client.test.ts`
- **Validate**: Unit tests; one live call per writing model

#### Task 6: Tailoring and fact check calls
- **Action**: `lib/ai/tailoring.ts`, `lib/ai/fact-check.ts`.
- **Validate**: Tests: refused, cut off, checker fails (all "not checked"), injected post

#### Task 7: Who may tailor
- **Action**: Allowlist, free-resume record, daily limits, 24-month erase, privacy page.
- **Validate**: Tests: two requests at once get one free resume; delete and sign up again gets none; a failed tailoring spends nothing

#### Task 8: Tailor button and change list
- **Time**: a writing call may run 240 s, so the route needs `maxDuration = 300` and the fact
  check must fit in what is left.
- **Action**: Route and read-only list: before, after, reason, source line, flag.
- **Validate**: Playwright against the stand-in. Code and security review, verification-loop, open PR B; you try it live

### PR C, `feat/tailoring-eval`: the gate

#### Task 9: 20-job test set
- **Action**: Script running analysis, tailoring and fact check on 20 posts with both models, over made-up profiles (yours too, kept out of git). Includes planted inflations to test the checker, and injected posts. Writes a side-by-side report with cost and time.
- **Validate**: `LIVE=1`; every planted inflation caught, no invented fact in unflagged changes. You read the report and pick the model

#### Task 10: Close the phase
- **Action**: Record the model in `docs/DECISIONS.md`, set the real cost beside the estimate in `PLAN.md`, update PRD status.
- **Validate**: verification-loop PASS, CI green

## Added 2026-12-16: free tier and match score

Decided in `docs/DECISIONS.md`. Build before task 10 closes the phase, each task starting
with a failing test.

#### Task 11: One free analysis
- **Action**: A person not in `TAILOR_EMAILS` gets one successful analysis. Reuse the
  once-per-person record built for the free resume (scrambled email, 24 months,
  `FREE_RESUME_SECRET`); remove the free-resume path, as tailoring is paid only. Say so on
  New job and Analysis, and update `/privacy`.
- **Mirror**: `lib/db/free-resume.ts`, `lib/tailoring/access.ts`
- **Validate**: Tests: two requests at once get one analysis; delete and sign up again gets
  none; a failed call or a non-job text spends nothing; an allowlisted email is not held to
  it. Security review.

#### Task 12: Match percentage
- **Action**: A pure function over the requirements (must-have weight 2, nice-to-have 1; met
  1, unclear a half, missing 0), shown on the analysis screen. No new Claude call.
- **Mirror**: `lib/job/schema.ts`
- **Validate**: Tests: all met is 100, none is 0, mixed weights and rounding, and it falls
  when a source line is removed. Playwright at 390px.

## Validation

```bash
pnpm lint && pnpm typecheck && pnpm test:coverage && pnpm build && pnpm e2e
```

## Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| A rewrite inflates what the person did | High | Two-layer check, planted cases in the test set, you read the report |
| The code check flags too much (any capitalised word) | Medium | Measure on the test set and tune before Phase 4 |
| A tailoring runs past the function's time limit | Medium | Medium effort, streaming; confirm the Vercel plan's cap before task 8 and time it in task 5 |
| A job post steers the model | Medium | Closed reply shape, no tools, injected posts in tests |
| One user runs up cost | Low | Token pre-check, daily limits, allowlist, Console spend limit |
| The beta fallback changes | Low | Kept in `lib/ai/client.ts` only; removable |
| Profiles and posts are personal data sent to Anthropic | Certain | Contact details left out, a line on screen and in the privacy page |

## Not in this phase

Accept and reject, inline editing, PDF export, payment and the 50 a month cap, the admin
page, URL input, light and strong levels.

## Acceptance

- [ ] A pasted post shows requirements met, missing or unclear
- [ ] Tailoring saves a version under its job and leaves the base profile unchanged
- [ ] Every change has a reason and source; anything not in the profile is flagged
- [ ] Every Claude call has a usage row with its cost
- [ ] A user cannot reach another user's job or resume
- [ ] 20-job test set passes with no invented facts, and the model is chosen
- [ ] Coverage 80% or more, CI green
