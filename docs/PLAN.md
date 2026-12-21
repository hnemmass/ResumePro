# ResumePro build plan with ECC

Dec 12, 2026 · @hamza

## Summary

ResumePro is a fresh rebuild of Resumefy. Someone enters their full career profile once, pastes a job post, and gets a resume tailored to that job. They review every change before they export it, and nothing gets invented. ECC runs the build: a plan for each phase, tests written first, a code review and a security scan before each merge, and a saved session at the end of each day.

**Key numbers**

- **ECC v2.2.3:** 72 agents, 328 skills, 99 commands. Install it one way only, use the standard hook profile, and add the common, typescript, react and web rule packs.
- **Stack:** Next.js 16.5, Tailwind and shadcn/ui, Neon Postgres with Prisma, Better Auth, the Claude API, Whop and Vercel.
- **Cost per tailored resume:** estimated at $0.09 on Sonnet 5.5, the chosen model (one measured run cost $0.016). Fixed costs are about $25 a month, so 3 paying users cover them.
- **Suggested price:** $12 a month or $29 for 3 months. Free users get one job analysis and no tailoring, and the fair-use cap is 50 resumes a month. That keeps a 62% to 77% margin for a typical user, and it's still well under Jobscan, Huntr and Jobright at about $40 to $50 a month.
- **Path to revenue:** 7 phases, from the product brief to the first paying users. Each phase has a gate it has to pass before the next one starts.

## 1. Set up ECC for ResumePro

Install ECC once on your personal Linux laptop with the guided setup, keep the standard hook profile, and add only the common and TypeScript rule packs. This is based on ECC v2.2.3, the version in the [repository](https://github.com/affaan-m/ECC) today.

**Why the personal laptop:** the Memory Vault CLI needs a global npm install, and the school laptop has no sudo. If you must use the school laptop, run `npm config set prefix ~/.npm-global` and add `~/.npm-global/bin` to your PATH first, so global installs land in your home folder.

### Step by step

1. **Check the prerequisites.** ECC 2.2 needs Node 18+, Git, and Claude Code 2.1+.

```bash
node -v && git --version && claude --version
```

2. **Install the plugin with one method only.** The README warns that stacking install methods duplicates skills, commands and hooks.

```bash
npx ecc-universal@2.2.3 setup
```

The alternative is `/plugin marketplace add https://github.com/affaan-m/ECC` then `/plugin install ecc@ecc` inside Claude Code. Pick one, never both, and never run `./install.sh --profile full` afterwards.

3. **Choose the hook profile: standard.** When the setup asks, keep `standard`. In v2.2.3, 8 hooks run under every profile and 16 more run only under standard and strict. Those 16 are the ones you want for a real product:
   - **GateGuard** questions the first edit to sensitive files (auth, payment code, migrations, secrets), which ResumePro has plenty of.
   - **Config protection** stops Claude from weakening your ESLint or Prettier config to make errors disappear.
   - **Format and typecheck at Stop** runs Prettier/Biome and `tsc` once per response instead of after every edit.
   - **Cost tracker and session save** feed `/cost-report` and `/resume-session`.

`minimal` is only worth it on a weak machine or a local model. Strict adds no extra hooks to this list in 2.2.3, so standard is the sensible default.

4. **Add the rule packs.** Plugins can't ship rules, so copy them yourself. Rules load into every session, so take only what ResumePro uses.

```bash
mkdir -p ~/src && cd ~/src
git clone https://github.com/affaan-m/ECC.git
mkdir -p ~/.claude/rules/ecc
cp -R ECC/rules/common ~/.claude/rules/ecc/
cp -R ECC/rules/typescript ~/.claude/rules/ecc/
cp -R ECC/rules/react ~/.claude/rules/ecc/
```

`common` covers testing, security, git workflow and code review. `typescript` and `react` match the stack in section 4. Skip `web` unless context stays light after a week, because each pack costs tokens on every turn.

5. **Set token-saving defaults** in `~/.claude/settings.json`, as ECC's token guide suggests: `"model": "sonnet"` for daily work, `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` at `50`, and `CLAUDE_CODE_SUBAGENT_MODEL` at `haiku`. Switch to `/model opus` for architecture and hard bugs. If you pay through a Claude subscription, also set `ECC_CONTEXT_MONITOR_COST_WARNINGS=off`, because its API-price estimates don't apply to you.
6. **Create the project and its CLAUDE.md.**

```bash
mkdir -p ~/src/resumepro && cd ~/src/resumepro && git init
claude
```

Inside Claude Code, run `/ecc:project-init` for a dry-run onboarding plan, then `/init` to draft CLAUDE.md. Keep CLAUDE.md under about 80 lines with: the one-line product goal, the stack, the folder map, the commands (`pnpm dev`, `pnpm test`, `pnpm e2e`), the per-feature loop from section 2, and three hard rules: no secrets in code, every AI call logs its token cost, and no feature merges without passing `verification-loop`.

7. **Turn on project memory** so decisions survive between sessions.

```bash
npm install -g ecc-universal@2.2.3
ecc memory init --scope project
ecc memory doctor
```

The vault lives in `.ecc/memory/` and is git-ignored by default. Treat it as notes, not truth: when a decision becomes final, move it into `docs/DECISIONS.md`.

8. **Scan your agent setup once** before you start building, and again before launch.

```bash
npx ecc-agentshield scan --path . --format text
```

This checks hooks, MCP config, permissions and agent files for leaked secrets and risky settings. Inside Claude Code the same scan is `/security-scan`.

Keep MCP servers under 10 per project. The README notes that each server's tool list eats into the context window.

## 2. How ECC drives the build

Every feature goes through the same eight-step loop, and each phase adds a few specialist skills on top. With the plugin install, commands carry the `ecc:` prefix (for example `/ecc:code-review`); they are written short below.

### The per-feature loop

1. **Write a lean PRD:** `/plan-prd "tailored resume from a job link"` produces a problem-first spec. This is where Resumefy went wrong: features were built before the user flow was decided.
2. **Plan it:** `/plan path/to/feature.prd.md`. The planner restates the requirement, lists risks and splits the work into steps, then waits for your OK before touching code.
3. **Tests first:** the `tdd-workflow` skill (agent: tdd-guide) writes failing Vitest tests for the slice.
4. **Implement the smallest slice** that turns those tests green. Use `/model opus` only for the architecture step or a hard bug.
5. **Review in a fresh context:** `/code-review` (agent: code-reviewer), plus the typescript-reviewer agent. The database-reviewer agent joins on its own when SQL or schema changes.
6. **Security pass when it matters:** the `security-review` skill for anything touching auth, payments, file uploads or text that goes into a prompt. Run `/security-scan` before each release.
7. **Verify:** the `verification-loop` skill runs build, typecheck, lint, tests with coverage, a security grep and a diff review, and gives PASS or FAIL. Nothing merges on FAIL. Use `/build-fix` (agent: build-error-resolver) when the build breaks.
8. **Close the session:** commit, then `/learn-eval` to keep patterns worth reusing, or `/save-session` if the feature isn't done. Next time, start with `/resume-session`.

Run `/compact` at the breakpoints the `strategic-compact` skill names: after research, after a milestone, after a failed approach. Never compact mid-implementation.

### ECC by phase

| Phase | Skills | Commands and agents | What it gives ResumePro |
| --- | --- | --- | --- |
| 0. Product and design | `product-lens`, `market-research`, `frontend-design-direction`, `design-system` | `/plan-prd`, `/plan-canvas` | A product brief with a go/no-go, competitor check, a design direction and tokens before any page exists |
| 1. Foundation | `api-design`, `postgres-patterns`, `prisma-patterns` | `/plan`, architect agent, database-reviewer | Schema, auth and folder layout reviewed before features pile on |
| 2. Profile and resume editor | `react-patterns`, `react-testing`, `accessibility`, `frontend-patterns` | `/code-review`, typescript-reviewer | Forms that save as you type, keyboard-friendly, WCAG 2.2 AA |
| 3. AI tailoring | `cost-aware-llm-pipeline`, `prompt-caching-strategy`, `prompt-optimizer`, `security-review` | `/code-review`, security-reviewer | Model routing, prompt caching, per-call cost logging, prompt-injection checks on pasted job posts |
| 4. Export and E2E | `e2e-testing`, `verification-loop` | e2e-runner agent, `/test-coverage` | Playwright tests for sign-up, tailor, export and pay; 80% coverage target |
| 5. Billing and launch | `security-review`, `production-audit`, `deployment-patterns`, `seo` | `/security-scan`, `/refactor-clean`, `/update-docs` | A launch audit, dead code removed, docs current, landing page indexed |
| Always on | `strategic-compact`, `context-budget`, `continuous-learning-v2` | `/cost-report`, `/save-session`, `/resume-session` | Lower token spend and memory across sessions |

**Skip for now:** the multi-model commands (`/multi-plan`, `/multi-execute`), Agent Teams and the `orch-build-mvp` GAN loop. They spend many context windows at once, and the README's own advice is to use them only when parallel work clearly pays off. A solo first version doesn't need them.

## 3. Product scope, user flow and design

The first version does one job well: turn a saved career profile and one job post into a tailored resume the person trusts, in under three minutes once the profile is saved, and under ten for a first-time user. Everything else waits.

### What the best tools do that feels clean

The November 2026 [Kickresume roundup](https://www.kickresume.com/en/blog/best-ai-resume-tailoring-tools/) and April 2026 [Huntr roundup](https://huntr.co/blog/best-resume-tailor) praise and criticise the same few things:

- **Praised:** a clear "what we changed" report (Kickresume), accepting or rejecting each change (Huntr, Jobscan, Jobright), a before-and-after view, keeping the base resume untouched (Careerflow), and a choice of how hard the AI rewrites (Kickresume's three levels).
- **Criticised:** all-or-nothing rewrites (AI Apply), invented numbers (Wonsulting), resumes that read like keyword lists from chasing a match score (Jobscan), slow setup before the first result (Careerflow), and prices hidden until sign-up (Jobright).

ResumePro turns that into five design rules:

1. **One main action per screen.** Profile, job, review, export. No dashboard full of widgets on day one.
2. **The resume is the hero.** A live A4 preview sits on the right of every editing screen, so people see the result as they type.
3. **Nothing changes without consent.** Every AI edit shows as a diff with a one-line reason, with Accept, Reject and Accept all.
4. **Never invent facts.** The model may reorder, reword and emphasise, but every claim must trace to the profile. A check flags any number or skill that isn't in the profile, and any inflated scope or seniority ("helped with" becoming "led").
5. **Show the price on the landing page.** No surprises after sign-up.

### Version 1 scope

| In version 1 | Later |
| --- | --- |
| Email magic link and Google sign-in | Chrome extension and auto-apply |
| Career profile: contact, summary, experience, education, skills, projects, certifications, languages | Interview prep |
| Prefill the profile from an uploaded PDF resume or LinkedIn PDF export | Cover letter and application message (version 1.1, cheap to add) |
| Job input by pasted text | Team or coach accounts |
| Job analysis: must-have and nice-to-have requirements, met or missing, a match percentage, and gaps | Multi-language interface |
| Tailored resume at one level: balanced | Job input by URL (version 1.1) |
| Diff review with accept or reject per change, plus inline editing | Light and strong tailoring levels |
| One ATS-safe template and PDF export | More templates |
| Applications list: job, resume version, status | DOCX export (version 1.1) |
| Usage and cost log per user, and an admin page |  |
| Delete the account and all its data |  |

### The user flow

1. **Landing page:** one sentence, a 20-second demo loop, the price, and "Try it free".
2. **Sign up** with Google or a magic link. No password.
3. **Build the profile:** upload an old resume to prefill it, or fill it by hand. Autosave on every field; a progress bar shows what's missing.
4. **Add a job:** paste the post.
5. **See the analysis:** the match percentage, the requirements met and missing, and gaps the person can fill with facts they forgot to add.
6. **Generate** the tailored resume. Show progress while it streams.
7. **Review the changes:** side-by-side diff, accept or reject each, edit inline.
8. **Export a PDF.** The resume version is saved under the job in the applications list.
9. **Paywall:** one job analysis is free. Tailoring, and a second analysis, ask for the plan, so it comes before step 6.

**Why one free analysis and no free tailoring:** an analysis costs about $0.001 and a tailoring about 2 to 18 cents (section 5), so people who never pay cost almost nothing. The match percentage shows what is missing before they pay. The trade-off: they cannot see a tailored resume first, though every competitor checked offers one or two free tailorings. Decided 2026-12-16 (`DECISIONS.md`).

### Visual direction

- **Palette:** near-white background, one ink colour for text, one accent for the main button and accepted changes, a soft red only for removed text. Run the `design-system` skill to save these as tokens and to flag "AI-slop" patterns.
- **Type:** one sans-serif family (Inter or Geist) at 3 sizes. The resume templates use their own print fonts.
- **Space:** generous margins, cards only where content is grouped, no gradients or glow effects.
- **Components:** shadcn/ui on Tailwind, so buttons, dialogs and forms are accessible by default.
- **Check before building:** sketch the 5 screens and review them with `/plan-canvas` before writing any page code.

## 4. Recommended stack

Keep Next.js, PostgreSQL and the Claude API from Resumefy, because the stack wasn't the problem, and ECC has ready skills and reviewers for every piece of it. What changes is the UI layer and how the AI calls are split.

| Layer | Choice | Why this one |
| --- | --- | --- |
| Framework | Next.js 16.5 with the App Router and TypeScript | Current stable line. A [security release](https://nextjs.org/blog/upcoming-nextjs-security-release-december-2026) lands on 16.5.x on December 15, 2026, so start on the patched version. ECC has `nextjs-turbopack`, `react-patterns` and the typescript-reviewer agent |
| UI | Tailwind CSS and shadcn/ui | Accessible components you own as code, which fits the clean look in section 3 |
| Database | PostgreSQL on [Neon](https://neon.com/pricing), with Prisma | Free plan while building; the Launch plan has no monthly fee, only usage. ECC's `prisma-patterns` covers the serverless connection traps |
| Auth | Better Auth with Google and email magic links, emails sent with Resend | No passwords to store or reset. Auth.js is now maintained by the Better Auth team, who recommend Better Auth for new projects |
| AI | Anthropic TypeScript SDK; Claude Haiku 5.5 for import and job analysis, Claude Opus 5.5 or Sonnet 5.5 for tailoring | Cheap model for extraction, strong model for writing. Section 5 compares the two writing options |
| PDF | `@react-pdf/renderer` on the server | Templates are React components, and no headless browser is needed inside a serverless function |
| Payments | Whop | Kept from Resumefy because payment options in Morocco are limited |
| Hosting | [Vercel](https://vercel.com/docs/plans/hobby): Hobby while building, Pro at $20 per month from launch | Vercel staff [say](https://community.vercel.com/t/is-hobby-plan-suitable-for-a-saas-prototype/7205) a product must move to Pro once it charges users |
| Tests | Vitest and Playwright | What ECC's `tdd-workflow` and `e2e-testing` skills expect |

### How the AI work is split

1. **Import** (once per user): Haiku 5.5 turns an uploaded PDF into profile fields with structured outputs.
2. **Job analysis** (per job): Haiku 5.5 extracts must-have and nice-to-have requirements and marks each one met or missing.
3. **Tailoring** (per resume): the writing model receives the profile, and the analysis, and returns resume JSON plus a reason for each change. The fixed system prompt is cached.
4. **Fact check** (per resume): Haiku 5.5 compares every claim in the output against the profile and flags anything new or inflated.
5. **Cost log:** every call writes model, input tokens, output tokens, cache reads and cost to a `usage_events` table, which feeds the admin page and the per-user cap.

Treat pasted job posts as untrusted text: keep them in a clearly marked block of the prompt, never in the system prompt, and run the `security-review` skill on that code path.

## 5. Running costs and pricing

Charge $12 a month, or $29 for three months, with one free job analysis, no free tailoring, and a fair-use cap of 50 tailored resumes a month. That keeps about 62% to 77% of each typical subscription after AI and payment costs, and still sits at half the price of the cheapest mainstream competitors.

### Cost of one tailored resume

Token counts are estimates for a two-page resume; measure the real numbers with the cost log in phase 3. Prices are Anthropic's [published rates](https://platform.claude.com/docs/en/about-claude/pricing) on December 12, 2026: Haiku 5.5 $0.10 in and $0.50 out, Sonnet 5.5 $2 and $10, Opus 5.5 $4 and $20, per million tokens.

| Step | Model | Tokens in / out | Cost |
| --- | --- | --- | --- |
| Job analysis | Haiku 5.5 | 6,000 / 1,500 | $0.001 |
| Tailoring, option A | Opus 5.5, medium effort | 11,500 / 6,500 (includes thinking) | $0.176 |
| Tailoring, option B | Sonnet 5.5 | 11,500 / 6,500 | $0.088 |
| Fact check | Haiku 5.5 | 10,000 / 500 | $0.001 |
| **Total per resume** |  |  | **about $0.18 (A) or $0.09 (B)** |

**Measured (2026-12-14):** one Sonnet 5.5 tailoring with its fact check cost $0.016 and took 12 s, against the $0.089 estimated for those two steps. It is a single run with four changes, so the margins below still use the higher estimate. Sonnet 5.5 (option B) was chosen on 2026-12-16.

The one-time profile import on Haiku 5.5 costs about $0.002. Prompt caching cuts the repeated system prompt to $0.20 (Opus) or $0.10 (Sonnet) per million tokens on cache hits, which saves only a cent or so here, because most of the cost is output.

**Which model:** start with Opus 5.5 at medium effort for the best writing, then run the same 20 real job posts through Sonnet 5.5 and compare them side by side. Switch only if you can't tell them apart. The Batch API halves prices, but it is asynchronous, so it doesn't fit a user waiting for their resume.

### Fixed monthly costs

| Item | Cost |
| --- | --- |
| Vercel Pro | $20 per month ([source](https://vercel.com/docs/plans/hobby)) |
| Neon Launch | Usage only: $0.106 per compute-hour and $0.35 per GB-month ([source](https://neon.com/pricing)); roughly $5 at launch traffic, my estimate |
| Whop | No monthly fee listed ([source](https://docs.whop.com/fees.md)) |

About $25 a month in total, so **3 paying users cover the fixed costs**.

### Payment fees

Whop's [fee page](https://docs.whop.com/fees.md) lists 2.7% + $0.30 per card payment, +1.5% for international cards and +1% when currency is converted. Most ResumePro buyers will pay with international cards, so plan on 5.2% + $0.30. Payouts to a Moroccan bank go by "international local bank transfer", whose fee Whop says varies by country; check it in the Whop dashboard before launch.

### Margin per subscriber

A typical user makes 20 tailored resumes a month; a heavy user hits the 50 cap.

| Plan | Price per month | Left after Whop | Margin, typical user (A / B) | Margin, heavy user (A / B) |
| --- | --- | --- | --- | --- |
| $9 monthly (Resumefy's price) | $9.00 | $8.23 | $4.63 / $6.43 (51% / 71%) | a $0.77 loss / $3.73 |
| **$12 monthly** | $12.00 | $11.08 | $7.48 / $9.28 (62% / 77%) | $2.08 / $6.58 |
| **$29 every 3 months** | $9.67 | $9.07 | $5.47 / $7.27 (57% / 75%) | $0.07 / $4.57 |

At $9, a heavy user on Opus loses money, and the $0.30 fixed card fee eats a larger share. At $12, every case stays positive.

The free analysis costs about $0.001 per sign-up, so AI cost to win a customer stays under 2 cents even if only 1 in 10 pays. PDF import, also open to free users, adds about $0.002.

### What competitors charge

| Tool | Monthly price | Cheaper long plan | Free tailoring |
| --- | --- | --- | --- |
| [Jobscan](https://tealhq.com/post/teal-vs-jobscan) | $49.95 | $89.95 per 3 months | 5 scans a month; AI tailoring is paid only |
| [Huntr](https://www.kickresume.com/en/blog/best-ai-resume-tailoring-tools/) | $40 | $90 per 3 months | 2 tailored resumes |
| [Jobright](https://www.kickresume.com/en/blog/best-ai-resume-tailoring-tools/) | $39.99 | $89.99 per 3 months | Daily credits |
| [Teal+](https://tealhq.com/post/teal-vs-jobscan) | $9 per week | Monthly and quarterly plans exist | Not stated |
| [Rezi](https://www.rezi.ai/rezi-docs/subscription-plans) | $29 | $149 lifetime | Limited free plan |
| [Kickresume](https://www.kickresume.com/en/blog/best-ai-resume-tailoring-tools/) | $24 | $8 per month on a yearly plan | 1 tailoring |
| [Careerflow](https://www.kickresume.com/en/blog/best-ai-resume-tailoring-tools/) | $23.99 | $54.99 per 3 months | Limited |
| [Wonderin AI](https://huntr.co/blog/best-resume-tailor) | $9.99 | Not stated | Free PDF downloads |

Job hunts are short, which is why several tools sell three-month plans and Teal sells by the week. ResumePro's $12 and $29 plans undercut every full-featured tool while charging more than the bare-bones ones. Revisit the price after the first 50 paying users: if fewer than 3% cancel each month, test $15.

## 6. Phases to first paying users

Each phase ends on a gate. Start the next phase only once the gate passes, and run `/save-session` at the end of every working day.

| Phase | What gets built | Main ECC tools | Gate to move on |
| --- | --- | --- | --- |
| 0. Brief and design | Product brief, user flow, screen designs, PRD | product-lens, market-research, frontend-design-direction, design-system, `/plan-canvas`, `/plan-prd` | You can explain v1 in one paragraph, and every v1 screen has a design |
| 1. Foundation | Repo, CLAUDE.md, auth, database schema, deploy on Vercel Hobby | `/project-init`, `/plan`, api-design, postgres-patterns, prisma-patterns, tdd-workflow | Sign up, log in and log out work on the live URL, and CI is green |
| 2. Profile and import | Profile editor, import from an old resume or LinkedIn PDF, base resume | react-patterns, accessibility, react-testing, `/code-review` | A new user can import a resume and have a clean profile in under 5 minutes |
| 3. Job analysis and tailoring | Job post analysis, tailoring, fact check, cost logging per request | cost-aware-llm-pipeline, prompt-caching-strategy, prompt-optimizer, `/cost-report` | A 20-job test set passes with no invented facts, and you've chosen Opus 5.5 or Sonnet 5.5 from the results |
| 4. Review and export | Change-by-change review with a score that updates on each decision (`DECISIONS.md`, 2026-12-17), change report, PDF export, applications list | frontend-patterns, e2e-testing, `/test-coverage`, verification-loop | The full flow passes in Playwright from job post to PDF |
| 5. Redesign, billing and launch prep | First the redesign (below), then Whop checkout, paywall and fair-use cap, admin page, landing page with the price shown, move to Vercel Pro | security-review, `/security-scan`, AgentShield, production-audit, seo, deployment-patterns | A test payment unlocks the plan, the security scan is clean, and the production audit passes |
| 6. Beta and first paying users | About 10 real users, fixes from their feedback, then open sales | `/learn-eval`, continuous-learning-v2, `/update-docs` | Your first paying users, and then enough of them to cover fixed costs (3 users) |

Phase 4 was built by 2026-12-19: review and editing, the score, PDF export and the applications list (each job's status, and whether a resume was downloaded).

### Phase 5, part 1: redesign (added 2026-12-19)

The screens work but look plain, and the flow feels complicated. This is done before billing, so the landing page and paywall are built on the new look.

**What changes**

- Each screen gives one clear button to the next step. Secondary actions become quiet links or move out of the way.
- A step indicator (Profile, Job, Analysis, Review, Export) and the same navigation on every screen.
- Every wait (PDF import, job analysis, tailoring, PDF build) shows a loading bar with a large, bold percentage. The Claude calls report no real progress, so the number is an estimate from the stage and the usual duration, and it never shows 100% before the result arrives.
- A new look for all screens and a real landing page, informed by competitors' designs. Borrow ideas and patterns, never their text, images or branding.

**Order, with the ECC tools for each step**

| Step | ECC tools | Done when |
| --- | --- | --- |
| 1. Audit the current screens and flow | `click-path-audit`, `browser-qa`, `product-lens` (user journey audit) | Each screen's confusing parts and extra buttons are listed (done: `docs/design/redesign-audit.md`) |
| 2. Study competitor designs | `market-research`, `competitive-platform-analysis` | A short list of patterns to borrow, with sources (done: `docs/design/competitor-patterns.md`; direction proposed in `docs/design/redesign-direction.md`) |
| 3. Set the direction and tokens | `frontend-design-direction`, `design-system`, `taste` | `docs/design/` is updated |
| 4. Mockups | `/ui-canvas`, `/plan-canvas` | The user has approved every screen (approved 2026-12-19: `docs/design/mockups.html`) |
| 5. Plan and build, one screen per PR | `/plan`, `tdd-workflow`, `react-patterns`, `motion-patterns`, `make-interfaces-feel-better` | Tests pass and the flow matches the mockups |
| 6. Check each PR | `/code-review`, `react-reviewer`, `a11y-architect`, `e2e-runner`, `seo` (landing page), `verification-loop` | WCAG 2.2 AA, and verification-loop passes |

**Step 5 and 6 done (2026-12-20):** every approved screen is built, one per PR: landing
(#29), Start and its wait (#30), the marked sample resume (#31), profile (#32), Job (#33),
Review with Add to profile (#34), change marks on the page (#35), Export (#36), Applications
and one navigation (#37), and Account (#38). Each passed review and CI before merging.

### Phase 5, part 2: billing (started 2026-12-21)

**Done, free of cost (2026-12-21):** the paywall and the admin page.

- **Paywall (#41):** paid access is a row in `paid_access`. Tailoring and job analyses after
  the free one check it. Free users get "See the paid plan", which opens `/upgrade`: the plan,
  its two options and, until a provider is set up, "Checkout opens soon". Fair use is 50
  tailored resumes in 30 days. A checkout provider plugs in at `lib/billing/checkout.ts`, with
  its webhook at `/api/billing/webhook`.
- **Admin page (#43):** `/admin`, for the addresses in `ADMIN_EMAILS` only. People, payers,
  AI cost by kind over 24 hours and 30 days, search by email, and the paid plan given or
  ended by hand.

**Waiting on the owner's choices, each costs money or opens an account:**

1. The checkout provider: Whop, as planned, or the Paddle seller account he already has.
2. Hosting: Vercel Pro ($20 a month) or the shared server prepared in #42 (`docs/deploy.md`).
3. The price on the landing page. The upgrade screen shows $12 a month or $29 for 3 months
   for now (`lib/billing/plans.ts`).

Then: the provider's adapter, a test payment that unlocks the plan, the steps listed at the
top of `lib/billing/checkout.ts`, the security scan and the production audit.

**Why this order:** the costly part, the Claude calls in phase 3, gets measured before you set the final price in phase 5. Phase 6 then tests the price on real people before you spend anything on marketing.

## Sources

All pages were read on December 12, 2026.

- ECC repository, README and hooks docs: https://github.com/affaan-m/ECC
- Claude API pricing page (Anthropic), for the Opus 5.5, Sonnet 5.5 and Haiku 5.5 prices
- Whop fees: https://docs.whop.com/fees.md
- Vercel Hobby plan limits: https://vercel.com/docs/plans/hobby
- Vercel community thread on commercial use of the Hobby plan
- Neon pricing: https://neon.com/pricing
- Next.js security release post (Vercel), for the 16.5.x patch due December 15, 2026
- Kickresume blog, November 10, 2026, for Kickresume, Huntr, Jobright and Careerflow prices
- Huntr blog, April 2, 2026, for Wonderin AI's price
- Teal blog comparing Teal and Jobscan, January 13, 2026, for Jobscan and Teal+ prices
- Rezi help docs on subscription plans, for Rezi's prices

The Neon cost of about $5 a month is my estimate for a small app. Whop's payout fees for local bank payouts vary by country, so check what applies in Morocco before launch.
