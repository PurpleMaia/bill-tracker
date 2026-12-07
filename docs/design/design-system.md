# Design system

The UI follows the Hawaiʻi Bill Tracker design system, direction **Loko**
(fishpond): light limu greens and soft cards to feel approachable, a sturdy
newsroom headline face to feel official, and one solid burnt-orange fill for
every civic action. The brand book, with live component previews, is the
Design System artifact at https://claude.ai/artifact/91Pry4m3geBtCG91Vdc5tB;
the direction comparison that chose Loko is at
https://claude.ai/artifact/K5iUojMvqRQXSzN9KPU1zW. This page records the rules
and where each one lives in the code.

## Principles

1. **Light and calm, not bubbly.** Pale limu ground, white cards with a
   hairline and a faint 1px shadow, 8–10px corners. No gradients, blur, glow or
   pastel rainbow.
2. **Three voices of type.** Libre Franklin (`font-display`, bold) for page
   titles, dialog titles, column step names and bill headlines; Atkinson
   Hyperlegible Next (`font-sans`, the default) for the interface; IBM Plex
   Mono (`font-mono`, `.docket`) for anything from the official record: bill
   numbers, committee codes, hearing times.
3. **One action, one colour.** `alaea` (ʻalaea, burnt orange) is only for the
   civic action on screen: testify, contact, submit. Use
   `<Button variant="act">`: solid fill, white text, no ledge or glow. One per
   view. Navigation and ordinary buttons use `ulu` (forest green).
4. **Words carry status.** Every status pill has a word; colour reinforces it.
5. **Hawaiian spelled correctly.** Use the ʻokina (U+02BB) and kahakō; all three
   faces carry them in their `latin` subset, so nothing falls back.

## Tokens

Defined as HSL variables in `src/app/globals.css` and exposed as Tailwind
colours in `tailwind.config.ts`. Use the named tokens in new code.

| Token | Tailwind | Use |
|---|---|---|
| `paper` / `paper-raised` / `paper-sunk` | `bg-paper`, `bg-paper-raised`, `bg-paper-sunk` | Page ground (#f2f6f2) / cards, inputs, dialogs (white) / column wells, table heads |
| `rule` / `rule-strong` | `border-rule`, `border-rule-strong` | Hairlines / control borders (≥3:1) |
| `ink` / `ink-muted` | `text-ink`, `text-ink-muted` | Text (14.9:1) / secondary text (≥5.4:1 on every ground and tint) |
| `ulu`, `ulu-600`, `ulu-100` | `bg-ulu` … | ʻUlu forest green: structure, header, links, selection, focus; first-chamber tint |
| `alaea`, `alaea-700`, `alaea-100`, `alaea-800` | `bg-alaea` … | Civic action fill (white text 5.2:1) and its hover; time-sensitive tint; urgency text |
| `kalo`, `kalo-100` | `text-kalo` … | Passed / enacted; signed-into-law tint |
| `uala-100` | `bg-uala-100` | Conference tint (ʻuala, sweet-potato purple) |
| `lehua`, `lehua-100` | `text-lehua` … | Failed / vetoed / destructive; vetoed tint |
| `sand` | `bg-sand` | Crossover tint |

The shadcn roles (`primary`, `secondary`, `muted`, `accent`, `destructive`,
`border`, `input`, `ring`, `chart-*`) and the older Food+ names (`olive`,
`ochre`, `coral`, `teal-light`) are mapped onto these, and Tailwind's
`white`/`gray`/`slate`/`neutral`/`zinc` are re-pointed at the limu paper → ink
ramp, so older classes stay on-palette.

Radius: 8px for controls (`rounded`, `-md`, `-lg`); 10px for cards and dialogs
(`rounded-xl`; `-2xl`/`-3xl` collapse onto it); 18px for board columns;
`rounded-full` for status pills, the bill-number pill, avatars and counts.
Shadow: cards carry a faint 1px shadow; `shadow-lift` is only for something in
the air (dragged card, menus, dialogs).

## Components in code

| Pattern | Where |
|---|---|
| Button variants: `act` (ʻalaea), `default` (ulu), `outline`/`secondary`/`ghost` (quiet), `destructive` (lehua outline), `link` (underlined) | `src/components/ui/button.tsx` |
| Status pill: Badge variants `hearing`, `info`, `passed`, `failed`; the card's `STAMP` class. Rounded, borderless tint, sentence case | `src/components/ui/badge.tsx`, `src/components/kanban/kanban-card.tsx` |
| Tabs: text on a hairline with a 3px ulu underline | `src/components/ui/tabs.tsx` |
| Inputs: white with a 2px bottom border | `src/components/ui/input.tsx`, `textarea.tsx` |
| Board column: phase tint, phase label in a white pill, bold Franklin step name, count in a white circle | `src/components/kanban/kanban-column.tsx`; phases from `getLegislativePhase`, `PHASE_LABELS`, `COLUMN_STEP_NAMES` in `src/lib/bills/kanban-columns.ts` |
| Bill card: bill number in an ulu pill, bold Franklin headline, status pills | `src/components/kanban/kanban-card.tsx` |
| `.docket`, `.eyebrow` utility classes | `src/app/globals.css` |

Board phase tints: first chamber `ulu-100`, crossover `sand`, conference
`uala-100`, governor `alaea-100`, signed into law (and law without
signature) `kalo-100`, vetoed `lehua-100`. Search and
recommendation status chips use the same phases
(`src/components/search/status-chip-classes.ts`).

## Avoid

Inter/Geist/system-font-only UIs, display fonts without the ʻokina, pastel
"fairy" palettes and bubbly 20px+ corners on cards, coloured left-border cards,
gradient or sparkle "AI" badges, emoji in the interface, orange on anything
that isn't a civic action, and more than one `act` button in view.
