# ResumePro v1

## Problem

A job seeker who applies to several roles has to reword their resume for each one. Doing it
by hand is slow, and AI rewrites can invent facts the person then has to defend.
Assumption: how often and how long is not measured.

## Evidence

- Assumption, needs validation via five hand-run tailoring sessions (see Open Questions).
- Secondary: invented metrics are a reported complaint about AI resume tools
  (`docs/research/competitor-traceability.md`; vendor and blog sources).

## Users

- **Primary** (assumption): in an active search, several applications a week, has real
  experience to reorder and emphasise, writes resumes in English.
- **Not for** (assumption): people with no experience to draw on, or wanting auto-apply.

## Hypothesis

We believe **tailoring where every change is shown with its source and nothing is invented**
will **remove the slow, risky rewrite** for **active job seekers**.
We'll know we're right when **5% or more of free users pay**.

## Success Metrics

All targets are proposed, not validated.

| Metric | Target | How measured |
|---|---|---|
| Free users who pay | 5% or more | Payments over sign-ups |
| Invented or inflated facts | 0 | 20-job test set |
| Paying users who export a tailored resume | 80% or more | Usage log |
| Returning user, paste to export (median) | under 3 min | Timestamps |
| First-time user, sign-up to export (median) | under 10 min | Timestamps |
| AI changes accepted | 60% or more | Review decisions |

## Scope

**MVP**: the version 1 table in `docs/PLAN.md` section 3, as cut in `docs/DECISIONS.md`.

Additions from the design work, approved (`docs/DECISIONS.md`):

- Each change shows the profile line it came from.
- "Accept all" skips flagged changes.
- v1 is light theme and English resumes only.
- One free job analysis per person; tailoring is paid only (2026-12-16).
- The analysis shows a match percentage (2026-12-16).

**Out of scope**

- URL input, light and strong levels, more templates, DOCX: later versions.
- Auto-apply, extension, interview prep, cover letters, teams: see `PLAN.md`.

## Delivery Milestones

Match the phases in `PLAN.md` section 6.

| # | Milestone | Outcome | Status | Plan |
|---|---|---|---|---|
| 1 | Foundation | Sign up, log in and log out work on the live URL; CI green | in-progress | `.claude/plans/resumepro-v1.plan.md` |
| 2 | Profile and import | A new user gets a clean profile in under 5 minutes | in-progress | `.claude/plans/resumepro-v1-phase2.plan.md` |
| 3 | Analysis and tailoring | 20-job test set passes with no invented facts; model chosen | complete (Sonnet 5.5; accepted on fewer than 20 posts) | `.claude/plans/resumepro-v1-phase3.plan.md` |
| 4 | Review and export | Job post to PDF works end to end; a score updates as changes are accepted or rejected | in-progress | `.claude/plans/resumepro-v1-phase4.plan.md` |
| 5 | Billing and launch prep | A test payment unlocks the plan; scan and audit pass | pending | — |
| 6 | Beta and first users | 3 or more paying users | pending | — |

## Open Questions

- [ ] Do at least three of five job seekers want to use it again after a hand-run session?
- [ ] Who are the first 10 users, and how are they reached?
- [ ] Do users need French or Arabic resumes after v1?
- [ ] What did Resumefy's usage and payments show?

## Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Users do the same with a general chatbot | High | High | Saved profile, per-change review, visible sources |
| Fact check misses inflation | Medium | High | Scope and seniority cases in the test set |
| First result takes too long | Medium | High | PDF import; measure first-time time to export |
| Subscribers leave once hired | High | Medium | 3-month plan; do not model long retention |
| Resume data is exposed | Low | High | Access checks, account deletion, security review |

---
*Status: DRAFT, requirements only. Implementation planning pending via /plan.*
