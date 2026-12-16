# ResumePro product brief

Dec 12, 2026. Product diagnostic based on `PLAN.md` section 3, with section 5 for pricing.
Lines marked **(assumption)** are not backed by the plan or by user evidence yet.

## v1 in one paragraph

A job seeker saves their career profile once, pastes a job post, and gets a resume tailored
to that job. Every AI change is shown with a reason and can be accepted or rejected, nothing
is invented, and the result exports to an ATS-safe PDF saved under that job.

## Seven questions

**1. Who is it for?** (assumption) Someone in an active job search who sends several
applications a week, has real experience to reorder and emphasise, and writes resumes in
English. "Anyone who needs a resume" is too wide. A student with an empty profile gets
little from a tool that may not invent anything.

**2. What is the pain?** (assumption) Rewriting a resume for each post is slow, so people
either send the same one everywhere or paste it into a chatbot and hope nothing was made up.
How often and how long has not been measured.

**3. Why now?** Models can do the rewrite for about $0.09 to $0.18 per resume (plan section
5), so a free first resume and a $12 plan are affordable. (The free first resume is replaced by one free analysis, decided 2026-12-16 and not built yet.) The same fact lets competitors,
and the user with a general chatbot, do it too.

**4. What is the 10-star version?** Paste a link and, a minute later, have a resume where
every line shows the profile fact behind it, the tool asks about the facts you forgot, and
it learns which versions got interviews.

**5. What is the MVP?** The thesis: people will pay for tailoring they can trust. The
smallest test of it is profile, pasted job post, analysis, one tailoring level, change
review, one template, PDF. See the scope cuts below.

**6. What is it not?** No auto-apply, Chrome extension, interview prep, cover letters, team
accounts or DOCX in v1. It is not a keyword stuffer and does not promise a higher ATS score.

**7. How do we know it works?** Proposed targets, all (assumption):

| Metric | Target |
| --- | --- |
| Invented facts on the 20-job test set | 0 |
| Sign-ups that export a tailored resume | 40% or more |
| Median time from pasted post to export, profile already saved | under 3 minutes |
| First-time user, from sign-up to first export | under 10 minutes |
| AI changes accepted | 60% or more |
| Free users who pay | 5% or more (section 5 works through 10%) |

## Risks

1. **A general chatbot is the real competitor**, and the plan does not mention it. ResumePro
   has to win on the saved profile, the change-by-change review and the fact check.
2. **The praised features are copied from competitors.** Diff review and an untouched base
   resume are expected, not a difference. Traceability to the profile is the angle to lead
   with, but others already claim it, so do not call it unique
   (`research/competitor-traceability.md`).
3. **The fact check may be too narrow.** Design rule 4 flags new numbers and skills, which
   misses inflation such as "helped with" becoming "led". The test set needs cases for
   scope and seniority.
4. **"Under three minutes" only holds for returning users.** Profile setup comes first, and
   section 3 lists slow setup as a complaint about competitors.
5. **Job searches are short**, so monthly subscribers will leave once hired. Do not model
   revenue as if they stay. The 3-month plan helps.
6. **Resumes are personal data.** Account and data deletion is built (Phase 1), so this risk is covered; the security review still applies.

## Changes to section 3 scope

Approved and applied to `PLAN.md` on Dec 12, 2026.

| Item | Decision | Why |
| --- | --- | --- |
| Job input by URL | Move to 1.1 | Paste is already the fallback; fetching adds SSRF risk and blocked sites |
| Three tailoring levels | Ship "balanced" only | Fewer prompts to write and test |
| Three templates | Ship one | One good ATS-safe template tests the thesis |
| Match score | Show met and missing requirements, no number. **Changed 2026-12-16:** a percentage is decided (`DECISIONS.md`), not built yet | A score invites the keyword chasing section 3 criticises |
| Account and data deletion | Add to v1 | Risk 6 |

## Recommendation: go, with one check first

The scope is focused, running costs are low and the trust angle is clear. The weak point is
that no user evidence supports questions 1 and 2.

**Next step:** ask five job seekers for their resume and a post they want, tailor each by
hand with a prompt, and show them the changes. Record how long they spend doing this today,
what they reject, and whether they would pay $12. Go ahead if at least three would use it
again. This also gives the first cases for the 20-job test set.

After that: `/plan-prd`, then screen designs reviewed with `/plan-canvas`.

## Open questions

1. Who are the first 10 users, and where will you reach them?
2. Do they need resumes in French or Arabic? v1 lists only a multi-language interface as
   later, and says nothing about the language of the resume.
3. What did Resumefy teach you: how many users, how many paid, why did they stop?
