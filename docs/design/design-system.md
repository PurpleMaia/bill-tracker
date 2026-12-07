# Design system

The UI follows the Hawaiʻi Bill Tracker design system: "paper, not glass". The
full brand book, with live component previews, is the Design System artifact at
https://claude.ai/artifact/91Pry4m3geBtCG91Vdc5tB. This page records the rules
and where each one lives in the code.

## Principles

1. **Paper, not glass.** Flat warm surfaces edged with hairlines. Nothing at
   rest has a shadow; no gradients, blur or glow.
2. **Three voices of type.** Newsreader (`font-display`) for what a bill means
   and page titles; Public Sans (`font-sans`, the default) for the interface;
   IBM Plex Mono (`font-mono`, `.docket`) for anything from the official record:
   bill numbers, committee codes, hearing times.
3. **One action, one colour.** `olena` (turmeric yellow) is only for the civic
   action on screen: testify, contact, submit. Use `<Button variant="act">`,
   one per view.
4. **Words carry status.** Every status chip has a word; colour reinforces it.
5. **Hawaiian spelled correctly.** Use the ʻokina (U+02BB) and kahakō; all three
   faces render them.

## Tokens

Defined as HSL variables in `src/app/globals.css` and exposed as Tailwind
colours in `tailwind.config.ts`. Use the named tokens in new code.

| Token | Tailwind | Use |
|---|---|---|
| `paper` / `paper-raised` / `paper-sunk` | `bg-paper`, `bg-paper-raised`, `bg-paper-sunk` | Page ground / cards, inputs, dialogs / column wells, table heads |
| `rule` / `rule-strong` | `border-rule`, `border-rule-strong` | Hairlines / control borders (≥3:1) |
| `ink` / `ink-muted` | `text-ink`, `text-ink-muted` | Text (13:1+) / secondary text (≥4.5:1 on every ground) |
| `kai`, `kai-600`, `kai-100` | `bg-kai` … | Structure, links, selection, focus; first-chamber tint |
| `olena`, `olena-100`, `olena-800` | `bg-olena` … | Civic action fill (ink text); time-sensitive tint; urgency text |
| `kalo`, `kalo-100` | `text-kalo` … | Passed / enacted; signed-into-law tint |
| `uala-100` | `bg-uala-100` | Conference tint (ʻuala, sweet-potato purple) |
| `lehua`, `lehua-100` | `text-lehua` … | Failed / vetoed / destructive; vetoed tint |
| `sand` | `bg-sand` | Crossover tint |

The shadcn roles (`primary`, `secondary`, `muted`, `accent`, `destructive`,
`border`, `input`, `ring`, `chart-*`) and the older Food+ names (`olive`,
`ochre`, `coral`, `teal-light`) are mapped onto these, and Tailwind's
`white`/`gray`/`slate`/`neutral`/`zinc` are re-pointed at the warm paper → ink
ramp, so older classes stay on-palette.

Radius: 4px (`rounded`, `-md`, `-lg`, and `-xl`/`-2xl`/`-3xl` collapse onto
it); 2px `rounded-sm` for stamps; `rounded-full` only for avatars and counts.
Shadow: `shadow-lift` only for something in the air (dragged card, menus,
dialogs).

## Components in code

| Pattern | Where |
|---|---|
| Button variants: `act` (ʻōlena), `default` (kai), `outline`/`secondary`/`ghost` (quiet), `destructive` (lehua outline), `link` (underlined) | `src/components/ui/button.tsx` |
| Stamp: Badge variants `hearing`, `info`, `passed`, `failed`; the card's `STAMP` class | `src/components/ui/badge.tsx`, `src/components/kanban/kanban-card.tsx` |
| Tabs: text on a hairline with a 3px kai underline | `src/components/ui/tabs.tsx` |
| Inputs: paper-raised with a 2px bottom border | `src/components/ui/input.tsx`, `textarea.tsx` |
| Board column: phase tint, eyebrow + serif step name, mono count, 2px ink rule | `src/components/kanban/kanban-column.tsx`; phases from `getLegislativePhase`, `PHASE_LABELS`, `COLUMN_STEP_NAMES` in `src/lib/bills/kanban-columns.ts` |
| Bill card: docket head with a dashed rule, serif title, stamps | `src/components/kanban/kanban-card.tsx` |
| `.docket`, `.eyebrow` utility classes | `src/app/globals.css` |

Board phase tints: first chamber `kai-100`, crossover `sand`, conference
`uala-100`, governor `olena-100`, signed into law (and law without
signature) `kalo-100`, vetoed `lehua-100`. Search and
recommendation status chips use the same phases
(`src/components/search/status-chip-classes.ts`).

## Avoid

Inter/Geist/system-font-only UIs, rounded-xl "soft" cards, coloured left-border
cards, gradient or sparkle "AI" badges, emoji in the interface, pill buttons,
and more than one `act` button in view.
