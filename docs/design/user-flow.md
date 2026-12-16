# ResumePro v1 user flow

```
Landing -> Sign in -> Profile (import or type) -> New job (paste) -> Analysis
        -> Review changes -> Export PDF -> Applications
                 free user: Tailor, or a second analysis -> Plan (paywall)
Account (from any signed-in screen): sign out, delete account and data
Admin: usage and cost per user
```

A returning user starts at Applications and goes straight to New job.

> Status (2026-12-16): built are screens 1 to 5 (the match percentage is not shown on
> screen 5 yet) and a read-only list of changes from screen 6. Not built: the free analysis
> and the match percentage (Phase 3, tasks 11 and 12); accept and reject, and export (Phase 4);
> the Plan screen, the 50-a-month cap and Admin (Phase 5).

## Screens and states

| # | Screen | Main action | Loading | Empty | Error and recovery | Partial | Success | Permission |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Landing | Try it free | n/a, static | n/a | n/a | n/a | n/a | Public |
| 2 | Sign in | Email me a link | Button shows "Sending" | n/a | Bad or expired link: send a new one | n/a | "Check your inbox" | Public |
| 3 | Profile | Add a job | PDF import progress, with cancel | Offer upload or typing | Unreadable PDF: keep the form, fill by hand. Failed save: keep text, retry | Imported with gaps: progress bar lists them | "Saved" | Own profile only |
| 4 | New job | Analyse job | "Reading the post" | Paste box | Too short or not a job post: say why, keep the text | n/a | Goes to analysis | Signed in |
| 5 | Analysis (with match percentage) | Tailor resume | Placeholder rows | Profile too thin: link to Profile | Retry, job text kept | Some requirements unclear: listed as such | Goes to review | Own jobs only |
| 6 | Review | Continue to export | Changes stream in | No changes needed: go to export | Stream breaks: keep finished changes, retry the rest | Fact check failed: mark all "not checked" | All reviewed | Own jobs only |
| 7 | Export | Download PDF | "Building your PDF" | n/a | Retry, decisions kept | n/a | Downloaded and saved to Applications | Own resumes only |
| 8 | Applications | New job | Placeholder rows | "No applications yet" plus New job | Retry | n/a | n/a | Own rows only |
| 9 | Plan (paywall) | Choose plan | Opening checkout | n/a | Payment failed: nothing lost, try again | n/a | Back to the waiting job | Signed in |
| 10 | Account | Sign out | Deleting | n/a | Deletion failed: say so, nothing half-deleted | n/a | Signed out after deletion | Own account only |
| 11 | Admin | Filter by month | Placeholder rows | "No usage yet" | Retry | n/a | n/a | Admin only, others get "not found" |

## Rules

- A change is pending until accepted or rejected. Pending changes are not exported.
- "Accept all" skips flagged changes; each needs its own decision.
- The base profile is never changed by tailoring.
- At the fair-use cap (50 a month), Tailor is disabled and shows the reset date.
- A free user has one analysis. After it, New job and Tailor say that the plan is needed.
