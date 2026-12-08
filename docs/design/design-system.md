# Design system

The UI keeps the original Food+ colours (warm cream, deep teal, olive, ochre,
coral) and restyles the components so they read as a civic record rather than
a stock UI kit: square corners, hairlines, monospaced stamps, ink rules. The
component reference, with live previews, is the Design System artifact at
https://claude.ai/artifact/91Pry4m3geBtCG91Vdc5tB. This page records the rules
and where each one lives in the code.

## Principles

1. **Paper, not glass.** Flat surfaces edged with hairlines, square 4px
   corners. Nothing at rest has a shadow; no gradients, blur or glow.
2. **Three voices of type.** Libre Franklin (`font-display`, bold) for page
   titles, dialog titles, column step names and bill headlines; Atkinson
   Hyperlegible Next (`font-sans`, the default) for the interface; IBM Plex
   Mono (`font-mono`, `.docket`) for anything from the official record: bill
   numbers, committee codes, hearing times.
3. **One action stands out.** The civic action on screen (testify, contact,
   submit) uses `<Button variant="act">`: deep-teal fill, white bold text and
   an ink ledge it presses onto. One per view.
4. **Words carry status.** Every status stamp has a word; colour reinforces it.
5. **Hawaiian spelled correctly.** Use the ʻokina (U+02BB) and kahakō; all three
   faces carry them in their `latin` subset, so nothing falls back.

## Tokens

Defined as HSL variables in `src/app/globals.css` and exposed as Tailwind
colours in `tailwind.config.ts`. Use the named tokens in new code.

The token names are the component layer's role names; the values are the
Food+ palette.

| Token | Value | Use |
|---|---|---|
| `paper` / `paper-raised` / `paper-sunk` | cream #faf8f5 / white / #f1ede6 | Page ground / cards, inputs, dialogs / table heads, neutral wells |
| `rule` / `rule-strong` | #e5e0d8 / #8f897e | Hairlines / control borders (≥3:1) |
| `ink` / `ink-muted` | #2b3634 / #5e666e | Text / secondary text (≥4.5:1 on every ground and tint) |
| `ulu`, `ulu-600`, `ulu-100` | deep teal #265e6e, teal-light, teal-soft | Structure, links, selection, focus; first-chamber tint |
| `alaea`, `alaea-700` | deep teal, darker teal | The `act` button fill and its hover |
| `alaea-100`, `alaea-800` | ochre-soft, ochre | Time-sensitive / governor tint; urgency text |
| `kalo`, `kalo-100` | #1e4620, #d6e8d4 | Passed / enacted; signed-into-law tint |
| `lehua`, `lehua-100` | #b41d1d, #f8d7d2 | Failed / vetoed / destructive; vetoed tint |
| `sand` | olive-soft #eaeed4 | Crossover / waiting tint |
| `uala-100` | lavender #ece6f1 | Conference tint |

The shadcn roles (`primary`, `secondary`, `muted`, `accent`, `destructive`,
`border`, `input`, `ring`, `chart-*`) and the older Food+ names (`olive`,
`ochre`, `coral`, `teal-light`) keep their original values. Tailwind's own
greys are untouched.

Radius: 4px (`rounded`, `-md`, `-lg`, and `-xl`/`-2xl`/`-3xl` collapse onto
it); 2px `rounded-sm` for stamps; `rounded-full` only for avatars and counts.
Shadow: `shadow-lift` only for something in the air (dragged card, menus,
dialogs).

## Components in code

| Pattern | Where |
|---|---|
| Button variants: `act` (teal with an ink ledge), `default` (teal), `outline`/`secondary`/`ghost` (quiet), `destructive` (lehua outline), `link` (underlined) | `src/components/ui/button.tsx` |
| Stamp: Badge variants `hearing`, `info`, `passed`, `failed`; the card's `STAMP` class. Square, bordered, mono, uppercase | `src/components/ui/badge.tsx`, `src/components/kanban/kanban-card.tsx` |
| Tabs: text on a hairline with a 3px ulu underline | `src/components/ui/tabs.tsx` |
| Inputs: white with a 2px bottom border | `src/components/ui/input.tsx`, `textarea.tsx` |
| Board column: phase tint, eyebrow + bold Franklin step name, mono count, 2px ink rule | `src/components/kanban/kanban-column.tsx`; phases from `getLegislativePhase`, `PHASE_LABELS`, `COLUMN_STEP_NAMES` in `src/lib/bills/kanban-columns.ts` |
| Bill card: docket head with a dashed rule, bold Franklin headline, stamps | `src/components/kanban/kanban-card.tsx` |
| `.docket`, `.eyebrow` utility classes | `src/app/globals.css` |

Board phase tints: first chamber `ulu-100`, crossover `sand`, conference
`uala-100`, governor `alaea-100`, signed into law (and law without
signature) `kalo-100`, vetoed `lehua-100`. Search and
recommendation status chips use the same phases
(`src/components/search/status-chip-classes.ts`).

## Avoid

Inter/Geist/system-font-only UIs, display fonts without the ʻokina, rounded-xl
"soft" cards, coloured left-border cards, gradient or sparkle "AI" badges,
emoji in the interface, pill buttons, and more than one `act` button in view.
