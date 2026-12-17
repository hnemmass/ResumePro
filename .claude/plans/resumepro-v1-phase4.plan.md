# Plan: ResumePro Phase 4, Review and export

**Source PRD**: `.claude/prds/resumepro-v1.prd.md`
**Selected Milestone**: 4, Review and export
**Complexity**: Large
**Status**: APPROVED 2026-12-17, with one change: everything on the tailored resume can be
edited, not only rewritten lines.

## Summary

The person accepts, rejects or edits each suggested change, watches the preview and a score
update, and downloads a PDF with only what they accepted. The base profile is never changed.
**Gate** (`PLAN.md`): Playwright passes from job post to PDF.

## Spec

- **Review** (`/jobs/[id]/review`): each change can be accepted, rejected or undone.
  "Accept all" skips flagged ones. Decisions are saved.
- **Editing**: everything on the tailored resume can be edited, added or removed: contact,
  summary, experience, education, skills, projects, certifications, languages. Edits belong to
  this version only, never the base profile. They are stored apart and laid over the
  decisions, so a later accept or reject does not erase them; where both touch the same text,
  the edit wins. The free number and tool check runs on edited text and only warns.
- **Preview**: shows the profile as tailored, with accepted changes only.
- **Score**: "Shown clearly: N%", updated on every decision (below).
- **Export** (`/jobs/[id]/export`): a short report (accepted, rejected, still pending), then
  Download PDF. Pending changes are left out, and the screen says how many.
- **Applications**: each job shows its status, which the person can change, and whether a
  resume was downloaded.
- One main action per screen: Tailor, then Continue to export, then Download PDF.

### How the score works

- The job's requirements are saved with the tailored version and sent to the writing model.
- The model also returns which requirements the untailored resume already shows clearly, and
  which each change makes clearer. No extra call.
- A requirement counts if it was already shown, or an accepted, unflagged change makes it
  clearer, **and** at least one of its source lines is still on the resume.
- Requirements the analysis marked "missing" never count.
- Hand edits never raise the score. Removing or replacing a requirement's lines can lower it.
- Weights as in the match percentage: must-have 2, nice-to-have 1, rounded down.
- So accepting can raise it, accepting a change that leaves lines out can lower it, and not
  every click moves it. Each change lists the requirements it highlights.
- Versions tailored before this have no score; the screen says to tailor again.

## Decided before starting (2026-12-17)

| # | Question | Decision |
|---|---|---|
| 1 | Does an accepted flagged change raise the score? | **No** |
| 2 | What can be edited? | **Everything** on the tailored resume |
| 3 | PDF font | **Embed Gelasio** in PDF and preview |
| 4 | Contact details | **From the current profile**, unless edited on this version |

## What you need to set up

| What | When | Notes |
|---|---|---|
| About $0.05 of API credit | Task 6 | One or two live tailorings to check the new reply |

No new accounts, secrets or Vercel settings.

## Patterns to Mirror

| Category | Source | Pattern |
|---|---|---|
| Naming | `lib/tailoring/review.ts` | Pure functions by domain, kebab-case files, named exports |
| Owner checks | `lib/db/resumes.ts:14` | Every query goes through `job: { userId }`, ids through `requireId` |
| Errors | `app/api/jobs/[id]/tailor/route.ts:40` | Typed `{ success, data, error }` with a table of refusals |
| Route guards | `app/api/jobs/[id]/tailor/route.ts` | Signed in, same origin, rate limit, `no-store` |
| Logging | same file | `log.error` with ids and error kind, never resume text |
| What is printed | `lib/profile/resume.ts:1` | `resumeContent` feeds both preview and PDF |
| Untrusted text | `lib/ai/tailoring.ts` | Its own content block, closed reply shape, no tools |
| Tests | `tests/tailor-route.test.ts`, `e2e/tailor.spec.ts` | Real local database, Claude stand-in |

`AGENTS.md`: read the matching guide in `node_modules/next/dist/docs/` before writing code.

## Files to Change

| File | Action | Why |
|---|---|---|
| `lib/tailoring/apply.ts` | CREATE | Snapshot plus decisions gives the tailored profile |
| `lib/tailoring/score.ts` | CREATE | The score |
| `lib/tailoring/edits.ts` | CREATE | The person's edits, laid over the decisions |
| `components/profile/` | UPDATE | Reuse the profile fields to edit a tailored version |
| `lib/tailoring/schema.ts`, `changes.ts`, `review.ts` | UPDATE | Requirement ids per change |
| `lib/ai/tailoring.ts` | UPDATE | Send requirements, ask what each change highlights |
| `lib/db/resumes.ts`, `lib/db/jobs.ts` | UPDATE | Decisions, edits, status, download date |
| `prisma/schema.prisma` + migration | UPDATE | `TailoredResume.edits`, `Change.requirementIds`, `TailoredResume.requirements`, `shownIds`, `exportedAt` |
| `app/jobs/[id]/review/`, `app/jobs/[id]/export/` | CREATE | The two screens and their actions |
| `components/job/change-list.tsx` | UPDATE | Accept, reject, undo |
| `app/jobs/[id]/page.tsx` | UPDATE | Link to review in place of the inline list |
| `templates/classic.tsx` | CREATE | The one ATS-safe PDF template |
| `app/api/resumes/[id]/pdf/route.ts` | CREATE | Builds the PDF on the server |
| `components/resume-preview.tsx` | UPDATE | Same font as the PDF |
| `app/applications/page.tsx` | UPDATE | Status and download state |
| `e2e/claude-stand-in.mjs`, `scripts/tailoring-eval/` | UPDATE | New reply shape |
| `package.json` | UPDATE | `@react-pdf/renderer`; a PDF text reader for tests (dev only) |

## Tasks

Each starts with a failing test, one commit per task. Five pull requests, each safe to go live.

### PR A, `feat/review`

#### Task 0: Intermittent E2E tests
- **Action**: Find why `profile.spec.ts:111`, `profile-import.spec.ts:110` and
  `tailor.spec.ts:27` failed once each. Time-box it, and record what is found.
- **Validate**: Full `pnpm e2e` passes
- **Found (2026-12-17)**: overload on this machine (3.3 GB of RAM). A full run had 16
  failures and took 34 minutes; all 16 passed when run alone, in 4 minutes. Failures were
  timeouts, saves still "Saving", and a browser that took over 180 s to launch. Some
  landed on the wrong account: the helper takes the newest printed link, so a late one
  from a timed-out test is likely picked up (not proven). Not fixed. CI is the full run.

#### Task 1: Apply decisions
- **Action**: `applyChanges(snapshot, changes)`: accepted rewrites and orders only.
- **Mirror**: `lib/tailoring/changes.ts`
- **Validate**: Tests: pending and rejected change nothing; a rewrite and a reorder of the
  same list together; a rewritten line that is then left out; the input is not mutated

#### Task 2: Save decisions
- **Action**: Accept, reject, undo, accept all.
- **Mirror**: `lib/db/resumes.ts`
- **Validate**: Tests: another user's change is refused; accept all skips flagged

#### Task 3: Review screen
- **Action**: The screen, with live preview and saving, keeping the choice if a save fails.
- **Mirror**: `components/preview-split.tsx`, `lib/profile/autosave.ts`
- **Validate**: Playwright, keyboard only and at 390px. Code and security review

### PR A2, `feat/review-edit`

#### Task 3b: Edit everything
- **Action**: Migration for `edits`; `lib/tailoring/edits.ts`; editing on the review screen,
  reusing the profile fields, with autosave that does not overwrite newer work.
- **Mirror**: `lib/profile/edit.ts`, `lib/profile/autosave.ts`, `components/profile/`
- **Validate**: Tests: every section can be edited, added to and removed from; the base
  profile is unchanged; an edit survives accept and reject; input passes the profile schema's
  limits; another user's version is refused. Playwright at 390px. Code and security review

### PR B, `feat/review-score`

#### Task 4: Score rules
- **Action**: `lib/tailoring/score.ts` as in the spec.
- **Mirror**: `lib/job/match.ts`
- **Validate**: Tests: flagged, rejected, missing requirement, source left out, no requirements

#### Task 5: Requirements in the tailoring call
- **Action**: Migration; new reply fields; unknown and "missing" ids dropped in code.
- **Mirror**: `lib/ai/tailoring.ts`
- **Validate**: Tests: made-up id, injected requirement text, job with no analysis

#### Task 6: Score on screen
- **Action**: The figure and each change's requirements.
- **Validate**: Playwright: the number moves on accept and on undo. One live tailoring

### PR C, `feat/export`

#### Task 7: PDF template and route
- **Action**: `templates/classic.tsx`, the font, the route with a per-person limit.
- **Mirror**: `app/api/jobs/[id]/tailor/route.ts`
- **Validate**: Tests read the PDF's text: accepted changes in, others out; another user gets
  "not found"; long and accented text. Security review

#### Task 8: Export screen
- **Action**: Report, Download PDF, "Building your PDF", retry, `exportedAt`.
- **Validate**: Playwright from job post to a downloaded PDF (the gate)

### PR D, `feat/applications`

#### Task 9: Applications list, then close the phase
- **Action**: Status and download state; update PRD and `PLAN.md`.
- **Validate**: verification-loop PASS, CI green

## Validation

```bash
pnpm lint && pnpm typecheck && pnpm test:coverage && pnpm build && pnpm e2e
```

## Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| The score is read as an ATS score or a promise | Medium | Label it "Shown clearly", list what it counts |
| The model is generous about what a change highlights | Medium | Drop missing and flagged; requirements are listed so the person can judge |
| The longer prompt and reply weaken tailoring or cost more | Medium | Live check in task 6; the cost log |
| PDF and preview break pages differently | High | Shared content and font; compare a two-page resume by eye |
| The PDF library fails on Vercel | Medium | Deploy task 7 to a preview and try it before task 8 |
| Another person's resume is downloaded | Low | Owner check in the query, tested |

## Not in this phase

Payment and the 50 a month cap, the admin page, DOCX, more templates, changes streaming in one
at a time.

## Acceptance

- [ ] Every change can be accepted, rejected and undone
- [ ] Everything on a tailored resume can be edited, and the edits reach the PDF
- [ ] "Accept all" skips flagged changes
- [ ] The score updates on each decision
- [ ] The PDF holds accepted changes only, and the base profile is unchanged
- [ ] A user cannot reach another user's resume or PDF
- [ ] Playwright passes from job post to PDF
- [ ] Coverage 80% or more, CI green
