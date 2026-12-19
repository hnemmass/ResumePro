# Redesign step 1: audit of the current screens (2026-12-19)

Method: every main screen walked and screenshotted at 1440px and 390px with the E2E setup
(stand-in AI, made-up data), then the click handlers read for paths that lose or contradict
work. No console errors. Not covered: an axe or keyboard pass, speed measurements, the
paywall (not built), PDF import and error states, and competitor onboarding (step 2).

## Fix first

| # | Problem | Where | Direction |
| --- | --- | --- | --- |
| 1 | "Tailor again" makes a new version with no warning. Only the latest is shown, so earlier choices and hand edits can no longer be reached. | Analysis | Confirm first, or carry edits over |
| 2 | Analysis says "66% match", then Review opens at "Shown clearly: 0%". Two scores with different meanings look like a loss. | Analysis, Review | One score, shown as before and after |
| 3 | "Continue to export" sits above the changes, so the main button skips the review. Undecided changes are then left out. | Review | Put it after the changes, or in a bottom bar with the count left |
| 4 | "Add it to your profile" leaves the job with no way back. The analysis stays old until "Analyse again", which a free user may have used up. | Analysis, Profile | Add in place, or return to the job |
| 5 | After the download there is no next step. | Export | "Mark as applied" and "Back to applications" |

## Whole app

- No step indicator: nothing shows Profile, Job, Analysis, Review, Export or where you are.
- The navigation differs by screen (two links, never all three), has no current-page mark,
  and the "ResumePro" name is not a link.
- The full email is in the header; on a phone it pushes the header to two lines.
- Controls look alike: outline buttons for actions, view switches, adding and removing.
- Waits are a line of text ("Reading the post", "Writing your changes"). Only PDF import has
  a bar, without a percentage.
- Plain look: one column of bordered boxes, little hierarchy. The preview's text is too small
  to read, and its letter spacing looks uneven.

## Screen by screen

| Screen | Confusing parts | Extra or misplaced buttons |
| --- | --- | --- |
| Landing | One sentence: no example, no steps, no reason to sign in | "Sign in" only; nothing says "try it" |
| Sign in | Clear | None |
| Profile | A very long form with all eight sections open. "Still missing" lists even certifications and languages as if required. | "Add a job" is at the very bottom. "Upload PDF", the quickest start, looks secondary. Seven full-width "Add" buttons. Up, Down and Remove under every bullet. |
| New job | Clear. Title and company add length for optional data. | None |
| Analysis | Three actions compete. "Tailoring finished." needs another click to see the result. | "Analyse again", "Tailor again" beside "Review changes" |
| Review | Two rows of switches on a phone (Review/Preview, Changes/Edit resume). A long score explanation comes before the changes. | "Undo" shown, disabled, on every undecided change |
| Edit resume | The whole profile form again, under the score and export button | Same as Profile |
| Export | Almost empty. "Undecided changes are left out" offers only a link back. | "Back to the review" is the only other path |
| Applications | Clear. A row does not say what to do next for that job. | None |
| Account | Says "Free plan" with nothing to do about it | "Sign out" is the large primary button |

## The journey (time to first value)

From sign-in to the first PDF takes at least seven main clicks across five screens, plus one
decision per change. Nothing tailored is visible until the fifth screen.

Top three fixes:

1. Start a new user with PDF upload alone, then go to the job post. Edit the profile later.
2. Go from the job post to Review in one flow, with the analysis as a summary on top.
3. One bottom bar on every step: where you are and the single next button.

Fix 2 changes the free and paid split (a free user gets analysis, not tailoring), so settle
it in the mockups.
