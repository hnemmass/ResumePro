# Redesign direction (approved 2026-12-19)

Made with the [unslop-anything](https://github.com/erkamyaman/unslop-anything) skill (commit
`04f98ea`), on top of [`redesign-audit.md`](redesign-audit.md) and
[`competitor-patterns.md`](competitor-patterns.md).

## Diagnosis

Verdict: the resume is the product, and it is the smallest thing on the screen.

Score: 14/24. Task path 2 · Truth 3 · Native fit ~3 · States 2 · Access ~3 · Specificity 1.
This is a heavy case, so page code waited for the direction to be approved.

Critical

- `components/job/tailor-button.tsx:69` "Tailor again" hides earlier choices and hand edits,
  with no confirmation or undo.

Noticeable

- `components/job/review-screen.tsx:262` "Continue to export" comes before the changes.
- `components/job/requirements.tsx:75` "66% match" is followed by "Shown clearly: 0%".
- `components/preview-split.tsx:26`, `components/profile/profile-editor.tsx:113` the preview
  is held to 420px and its text cannot be read.
- `components/app-bar.tsx:11` navigation differs by screen, the name is not a link, and
  there is no step or current-page mark.
- `app/globals.css` off-white, bordered cards, one accent, Inter, one radius: the skill's
  "new default" look. Nothing but the words says this is a resume tool.

Minor: `app/account/page.tsx:27` "Sign out" is the main button.

Detector: 4 hits in 67 files, none needing a fix now. The uppercase headings are the resume
template's own style, `components/ui/button.tsx` is shadcn, `app/error.tsx` already gives a
next step, and Inter is the chosen brand font.

Worth keeping: the source line under each change, "Check this" flags, red only for removed
text, 44px controls, real buttons and links, save status and retry.

Not checked: performance, keyboard and screen reader passes, dark mode (v1 is light only),
768px and 1920px widths, 200% zoom, the fresh-reviewer step.

## Direction

- **Product:** turns a saved profile and a job post into a resume its owner can defend.
- **Use:** repeatedly, between other applications, often on a phone; the question is "what
  changed, and is it true?"
- **Character:** exact, plain, like an editor's proof.
- **Bright spot:** the A4 page. It is the largest thing on screen, and suggested changes are
  marked on it: struck through in soft red, added text underlined in the accent.
- **Signature:** numbered margin marks that tie each change on the page to its reason and
  the profile line it came from.

It stays inside the current rules: same colours, Inter, three sizes, no gradients or glow.
The character comes from layout and the proofreading marks, not from decoration.

## Layout it implies

- The page takes about 60% of a wide screen; changes sit beside it as margin notes, with
  fewer boxes.
- One bar on every step: Profile, Job, Review, Export, plus the single next button.
- On a phone, the marked page is the review screen, and a tapped mark opens its note.

## Approved changes

1. **Join Analysis and Review** into one "Review" step, with the match summary on top. A free
   user would see the analysis there, with tailoring locked.
2. **Step bar and next button** replacing today's differing header links.
3. **New users start with PDF upload** alone; the long form comes later.
