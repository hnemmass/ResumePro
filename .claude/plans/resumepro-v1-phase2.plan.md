# Plan: ResumePro Phase 2, Profile and import

**Source PRD**: `.claude/prds/resumepro-v1.prd.md`
**Selected Milestone**: 2, Profile and import
**Complexity**: Large
**Status**: APPROVED 2026-12-13, with the recommendation on all three decisions.

## Summary

Build the profile screen: every section editable, saved as you type, with a live A4 preview
and a progress bar. Add PDF import (resume or LinkedIn export) with Claude Haiku 5.5, the
first AI call, with cost logging and a daily limit. **Gate:** a new user can import a resume
and have a clean profile in under 5 minutes.

## Decisions needed before starting

| # | Question | Recommendation |
|---|---|---|
| 1 | What draws the live preview? | **HTML and CSS** now. Phase 4 builds the PDF template to match it. Using react-pdf now keeps the two identical, but is slower to redraw on each keystroke |
| 2 | Import when the profile already has content? | **Ask, then replace** the whole profile. No merging |
| 3 | How many imports per user? | **5 in 24 hours** |

## What you need to set up

| What | When | Notes |
|---|---|---|
| Anthropic API key | Before the live check in task 6 | From the Claude Console; billed apart from a Claude subscription. Put it in `.env.local` and in Vercel, never in the chat |
| Spend limit in the Console | Same time | The per-user limit does not stop someone making many accounts |
| Vercel `ANTHROPIC_API_KEY` | Before merging task 6 | Production refuses to start without it |
| 3 to 5 real resumes you may use | Task 10 | Include one LinkedIn PDF export |

Cost per import: about $0.002 (estimate in `PLAN.md` section 5).

## Patterns to Mirror

| Category | Source | Pattern |
|---|---|---|
| Data access | `lib/db/jobs.ts:6`, `lib/db/require-id.ts:5` | Only `lib/db/`; every query takes `userId` through `requireId` |
| Server actions | `app/account/actions.ts:17` | `requireUser()` first, id from the session, typed result, plain message to the user |
| Errors and logs | `lib/log.ts:33` | `log.error` with ids only; never resume text |
| Env | `lib/env.ts:24` | Optional locally, required in production |
| Pages | `app/applications/page.tsx:32` | Server component in `<Suspense>` with placeholder rows |
| Validation | `lib/profile/schema.ts:63` | Zod at every boundary |
| Tests | `tests/db.test.ts:14`, `tests/factories.ts:5` | Real test database, factories, Arrange-Act-Assert |
| AI calls | none yet | This phase sets it: one file per job in `lib/ai/` |

`AGENTS.md`: read the matching guide in `node_modules/next/dist/docs/` before writing code.

## Design

**Saving.** The browser holds the profile and saves it whole, about 800 ms after typing
stops, one save at a time. Each save sends the `updatedAt` it started from; if another tab
saved first, it is refused with "Reload to see the newer version". A failed save keeps the
text and offers retry.

**Never invent dates.** Two schema changes, both accepting old data:
- Dates may be a year (`2021`) or a year and month (`2021-03`). Today a month is required.
- Jobs get `current`. A missing end date never prints as "Present".

**Import flow.** Upload to `app/api/profile/import/route.ts` (a route, so Cancel can abort):
1. Check sign-in, `Origin`, file type by its first bytes, size up to 4 MB (Vercel's cap is 4.5 MB).
2. Count tokens first (free) and refuse very long files, so one upload cannot cost much.
3. Reserve a usage row and check the daily limit.
4. Haiku 5.5: the PDF as a document block, structured output, low effort.
5. The server assigns the ids, validates with the profile schema, and returns a draft.
6. The browser loads the draft into the editor, which saves it.

The PDF is not stored. It is untrusted: instructions stay in the system prompt, the file
goes in the user turn, and the model has no tools. Anything that fits no section
(volunteering, awards) is listed on screen as "not imported", never dropped silently.

## Files to Change

| File | Action | Why |
|---|---|---|
| `lib/profile/schema.ts` | UPDATE | Year-only dates, `current` |
| `lib/profile/{empty,edit,completeness,format}.ts` | CREATE | Pure functions: immutable edits, progress, date text |
| `lib/db/profile.ts` | UPDATE | Validated read, conflict-safe save |
| `lib/db/usage.ts` | CREATE | Reserve, record and count usage rows |
| `lib/ai/{client,pricing,import}.ts` | CREATE | SDK client, cost, extraction |
| `lib/env.ts`, `.env.example` | UPDATE | `ANTHROPIC_API_KEY` |
| `app/profile/{page.tsx,actions.ts}` | CREATE | Screen 3 and its save action |
| `app/api/profile/import/route.ts` | CREATE | Upload |
| `components/profile/`, `components/resume-preview.tsx` | CREATE | Section forms, upload card, A4 sheet |
| `components/app-bar.tsx`, `app/applications/page.tsx` | UPDATE | Two links; new users go to Profile |
| `tests/`, `e2e/`, `playwright.config.ts` | CREATE / UPDATE | Tests; a local stand-in for the Claude API |
| `package.json` | UPDATE | Add `@anthropic-ai/sdk` |

No new table: `profile.data` is JSON and `usage_event` already exists. Two migrations were still added during the phase: `profile_writer` and `usage_survives_deletion` (see Task 10).

## Tasks

Branch `feat/profile` from `main`. Each task with behaviour starts with a failing test, one
commit per task. Two pull requests: tasks 1 to 5 (editor), then 6 to 10 (import).

### Task 1: Profile rules
- **Action**: Schema changes, empty profile, immutable add/update/remove/move, completeness, date formatting.
- **Mirror**: `lib/profile/schema.ts`, `tests/profile-schema.test.ts`
- **Validate**: `pnpm test`, including old profiles still parsing

### Task 2: Loading and saving
- **Action**: `saveProfile(userId, data, updatedAt)` and the server action, with a size cap.
- **Mirror**: `lib/db/jobs.ts`, `app/account/actions.ts`
- **Validate**: Tests for invalid data, stale save, signed-out save, one user unable to touch another's

### Task 3: Editor, contact to experience
- **Action**: `/profile` with autosave and its states; contact, summary, experience with bullets. New users land here.
- **Mirror**: `app/applications/page.tsx`, `docs/design/screens.html` screen 3
- **Validate**: Playwright: type, reload, text is there; keyboard only

### Task 4: Remaining sections
- **Action**: Education, skills, projects, certifications, languages; progress bar with what is missing. "Add a job" stays disabled until Phase 3.
- **Validate**: Playwright: add and remove an entry in each section

### Task 5: Live preview
- **Action**: A4 sheet, sticky from 900px, Edit / Preview switch below. Long profiles flow onto a second sheet.
- **Mirror**: `docs/design/DESIGN.md` layout
- **Validate**: Playwright at 1440px and 390px, no sideways scroll; then review and open PR 1

### Task 6: AI client and cost
- **Action**: `lib/ai/client.ts`, `pricing.ts`, `lib/db/usage.ts`, env variable. Every call writes a usage row, failed ones too. Refused and cut-off replies are errors.
- **Validate**: Unit tests for cost, limit and failure paths with a mocked client; one live call with your key
- **Status**: built 2026-12-13. The live call was made the same day: one real import of a
  made-up one-page PDF through `importResume` cost $0.00043 (3,490 input and 161 output
  tokens) and copied every value without adding any.

### Task 7: Extraction
- **Action**: `lib/ai/import.ts`: prompt (copy, never infer or improve), output schema, mapping to a profile.
- **Validate**: Tests: missing values stay empty, ids are unique, over-long output is rejected
- **Status**: built 2026-12-13, tested with a mocked client. One live call so far
  (see task 6); accuracy on real resumes is still task 10.

### Task 8: Upload route
- **Action**: The six steps under Design.
- **Validate**: Tests for signed-out, wrong origin, wrong type, too big, too long, sixth import, model failure
- **Status**: built 2026-12-13. Also 10 tries a minute, a 60,000-token cap, and cancel
  stopping the import until the paid call starts (`supportsCancellation` in `vercel.json`,
  not yet seen on the live site). The token count is free and writes no usage row.

### Task 9: Upload screen
- **Action**: Upload card, progress with Cancel, replace confirmation, "not imported" list, a line saying the file is sent to Anthropic to be read. An unreadable PDF leaves the form as it was.
- **Validate**: Playwright against the stand-in API: import, cancel, failure
- **Status**: built 2026-12-13, tested against `e2e/claude-stand-in.mjs`.
  Also: the profile is saved before the file is sent (no import if that fails), the route
  refuses an upload from another account's screen, and closing the tab while a file is
  being read asks first. The "not imported" list is lost on reload.

### Task 10: Accuracy check, review, gate
- **Action**: A script that imports made-up sample PDFs and lists any value not in the source. Then `/ecc:code-review`, security review of the upload and prompt, accessibility pass, verification-loop, open PR 2, update docs.
- **Validate**: verification-loop PASS; nothing invented; you time a real import on the live site: under 5 minutes
- **Status**: 2026-12-14. `pnpm accuracy` built (stand-in by default, `LIVE=1` pays), the three
  reviews done and their code and accessibility findings fixed, verification-loop PASS.
  Then fixed: usage rows outlive their account and a scrambled email keeps the daily limit,
  and everyone together gets 100 imports a day (migration `usage_survives_deletion`).
  Live accuracy run made once: 4 samples, about $0.003, no profile field invented or lost,
  the hidden instruction not obeyed. It flagged five "not imported" lines for their labels;
  the checker was fixed for that and not rerun live.
  Still open: real resumes and the live timing (not recorded in the repo). PR 2 is merged
  (PRs #7 and #8). Since then, a daily cron erases expired keys (`vercel.json`, 03:00 UTC),
  and the sign-in email has a Turnstile bot check (b263ade).

## Validation

```bash
pnpm lint && pnpm typecheck && pnpm test:coverage && pnpm build && pnpm e2e
```

## Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Import invents or rewords facts, which later checks then treat as true | Medium | Copy-only prompt, accuracy script, user reviews every field |
| Two-column LinkedIn PDFs import badly | Medium | Real export in the sample set; raise effort or move to Sonnet 5.5 if needed |
| Autosave loses text | Medium | One save at a time, conflict check, keep text on failure |
| Upload runs up cost | Low | Token pre-check, daily limit, Console spend limit |
| Preview differs from the Phase 4 PDF | Medium | One shared formatting module; compare in Phase 4 |
| Resume text reaches logs | Low | Log error names and ids only; test it |
| Next.js patch on Dec 15 lands mid-phase | High | Ship it on its own branch first, then rebase |

## Not in this phase

Job input, analysis, tailoring, PDF export, DOCX import, photo, custom sections.

## Acceptance

- [ ] A new user imports a resume and has a clean profile in under 5 minutes
- [ ] Every section can be edited and survives a reload
- [ ] The preview updates while typing, at both widths
- [ ] Every Claude call has a usage row with its cost
- [ ] A user cannot reach another user's profile
- [ ] Coverage 80% or more, CI green
