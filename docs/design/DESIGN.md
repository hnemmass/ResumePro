# ResumePro design system

Tokens: [`design-tokens.json`](design-tokens.json). Screens: [`screens.html`](screens.html).
Flow and states: [`user-flow.md`](user-flow.md).

## Direction

- **Job:** turn a saved profile and a job post into a resume the person trusts.
- **Audience:** someone applying repeatedly, who scans for "what changed and is it true".
- **Tone:** calm, plain, editorial. A writing desk, not a dashboard.
- **Memorable detail:** every change shows the profile line it came from, next to the diff.

## Colour

| Token | Use |
| --- | --- |
| `bg`, `surface` | Page, and grouped content or the A4 sheet |
| `ink`, `inkMuted` | The one ink colour, and its lighter tint for secondary text |
| `line` | Decorative dividers only |
| `controlBorder` | Borders of inputs and secondary buttons (3:1 or better) |
| `accent`, `accentSoft` | The one main button per screen, the current step and page, change numbers |
| `removedText`, `removedBg` | Removed text, always with a strikethrough |
| `success`, `successSoft` | Met requirements, accepted changes, a downloaded resume |
| `warning`, `warningSoft` | What needs a look: unclear requirements, "Check this" flags, changes left to review, empty sections |
| `danger`, `dangerSoft` | Missing requirements and errors |
| `tint` | The step bar and the match summary panel |

Every text pair above is at least 5.5:1 (checked 2026-12-20). Colour is never the only
signal: removed text is struck through, added text is underlined, and every state carries a
word ("Met", "Missing", "Check this"). States are shown as tinted cards with a solid label,
not as coloured side stripes. Added on 2026-12-20 at Hamza's request for more colour.

## Type, space, shape

- Inter, three sizes: 14, 16, 28. Resume templates use their own print fonts.
- 4px spacing scale. Cards only where content is grouped, never nested.
- No gradients, glow or decorative shadows. v1 is light theme only.
- Motion: only to show that a change was accepted or rejected, and none under
  `prefers-reduced-motion`.

## Layout

- From 900px: work on the left, live A4 preview sticky on the right.
- Below 900px: one column, with an Edit / Preview switch so the preview stays one tap away.
- One filled button per screen. Everything else is outlined or a text link.
- Components come from shadcn/ui.
