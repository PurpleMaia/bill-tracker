# Design system

The UI uses the Food+ brand palette: Dark Blue #285d6c, Light Blue #c0d6df,
Green #b0b862, Salmon #ed6b4d and Purple #49304d, plus lightened tints of each,
on a warm cream ground. The brand font is Faktum (not wired in yet: the app needs
licensed font files). The components are restyled the components so they feel calm and approachable rather than
like a stock UI kit: crisp 4px controls on softer 10px cards, white cards with a faint shadow,
pill status chips and pill column heads. The
component reference, with live previews, is the Design System artifact at
https://claude.ai/artifact/91Pry4m3geBtCG91Vdc5tB. This page records the rules
and where each one lives in the code.

## Principles

1. **Light and calm, not bubbly.** White cards with a hairline and a faint
   1px shadow, 10px corners; controls 4px. No gradients, blur or glow.
2. **Three voices of type.** Libre Franklin (`font-display`, bold) for page
   titles, dialog titles, column step names and bill headlines; Atkinson
   Hyperlegible Next (`font-sans`, the default) for the interface; IBM Plex
   Mono (`font-mono`, `.docket`) for anything from the official record: bill
   numbers, committee codes, hearing times.
3. **One action stands out.** The civic action on screen (testify, contact,
   submit) uses `<Button variant="act">`: solid deep-teal fill and bold white
   text. One per view.
4. **Words carry status.** Every status pill has a word; colour reinforces it.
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
| `ulu`, `ulu-600`, `ulu-100`, `sky` | Dark Blue #285d6c, #2f6d7e, Light Blue tint #e0eaef, Light Blue #c0d6df | Structure, links, selection, focus; first-chamber tint |
| Nav header | Dark Blue (`primary`) with white text and a Green (`olive`) rule; the current page is underlined in Green. The logo is the Olive Green Food+ mark (`public/brand/foodplus-olive.svg`) on a white tile, on every page | The icons are drawn for a white ground (their gaps are transparent, so the teal would show through them); one tile everywhere keeps the logo steady between pages. The favicon is the Food+ mark without a tile |
| `alaea`, `alaea-700` | Salmon deepened to #c24b31 (white text 4.8:1; pure #ed6b4d is only 3.1:1), #a63a22 | The `act` button fill and its hover |
| `alaea-100`, `alaea-800` | warm amber #fae0b4 (warmer than crossover's yellow), ochre #7a561f (5.2:1) | Time-sensitive / governor tint; urgency text |
| `kalo`, `kalo-100` | #1e4620, #d6e8d4 | Passed / enacted; signed-into-law tint |
| `lehua`, `lehua-100` | #b41d1d, #f8d7d2 | Failed / destructive; failed tint |
| `veto`, `veto-600`, `veto-100` | #6b2e36, #9a4c56, #e8d4d7 | Vetoed: text, progress point, tint |
| `sand` | Food+ yellow #f7efde (text: `alaea-800` ochre) | Crossover / waiting tint |
| `uala`, `uala-100` | Purple #49304d, Purple tint #ede6ee | Conference text and tint; Find Bills card titles |

The shadcn roles (`primary`, `secondary`, `muted`, `accent`, `destructive`,
`border`, `input`, `ring`, `chart-*`) map onto these. The older Food+ names now carry brand values: `olive` = Green,
`olive-deep` #70733b (the Find Bills panel: brand Olive Green #898c48 deepened, white text 5.0:1),
`olive-dark` #575e1e, `olive-soft` = Green tint, `ochre`/`ochre-soft` keep the original
ochre and yellow, `coral` = Salmon (decorative only); `teal-light` is unchanged. Tailwind's own
greys are untouched.

Radius: 4px for controls (`rounded`, `-md`, `-lg`), so not everything has the same curve; 10px for cards and dialogs
(`rounded-xl`; `-2xl`/`-3xl` collapse onto it); 18px for board columns;
`rounded-full` for status pills, the bill-number pill, avatars and counts.
Shadow: cards carry a faint 1px shadow; `shadow-lift` is only for something in
the air (dragged card, menus, dialogs).

## Components in code

| Pattern | Where |
|---|---|
| Button variants: `act` (solid Salmon, bold), `act-outline` (white, Salmon outline and words), `default` (teal), `outline`/`secondary`/`ghost` (quiet), `destructive` (lehua outline), `link` (underlined) | `src/components/ui/button.tsx` |
| Status pill: Badge variants `hearing`, `info`, `passed`, `failed`. Rounded, borderless tint, sentence case | `src/components/ui/badge.tsx` |
| Tabs: text on a hairline with a 3px ulu underline | `src/components/ui/tabs.tsx` |
| Inputs: white with a 2px bottom border | `src/components/ui/input.tsx`, `textarea.tsx` |
| Board column: phase tint, phase in plain words, bold Franklin step name, count in a white circle. Its "?" only explains the stage, never repeats the name. The column is one tinted shape: cards fade out above the "Track bills at this stage" button over a short 12px strip, and the button's bottom corners follow the column's | `src/components/kanban/kanban-column.tsx`; phases from `getLegislativePhase`, `PHASE_LABELS`, `COLUMN_STEP_NAMES` in `src/lib/bills/kanban-columns.ts` |
| Bill card: bill number with its drafts ("HB 1427 HD1", the last one is current), bold Franklin headline, one line of news in its own soft panel (`lib/bills/card-facts.ts`), team activity as coloured words, one action button with an icon (pen to write, envelope to contact): filled Salmon when it is due within two days, white with a Salmon outline (`act-outline`) otherwise. Committees are named in full, with codes in the tooltip. Its small tools (tags, assign, remove) are icon only and named on hover (`card-tool.tsx`). A stopped card is tinted whole (`lehua-50`, or `ochre-50` when its companion is moving) with "Why?", or an ⓘ for the companion, at the lower right | `src/components/kanban/kanban-card.tsx` |
| `.docket`, `.eyebrow` utility classes | `src/app/globals.css` |

Board phase tints: first chamber `ulu-100`, crossover `sand`, conference
`uala-100`, governor `alaea-100`, signed into law (and law without
signature) `kalo-100`, vetoed `veto-100` (dusty rose; red stays for failed bills). Every bill on the veto list wears that rose in lists and bill details too. Search and
recommendation status chips use the same phases
(`src/components/search/status-chip-classes.ts`).

Find Bills, the bill dialog and the board follow a stricter set of rules, to be applied to
the other pages as they are redesigned:

- Say each thing once. Icons go on action buttons and in the search box only, plus
  one round picture per recommendation topic (`TopicName`).
- One filled Salmon (`act`) button per view (on the board, only on cards with something due within two days; the time left sits on the button's right). Summarize is white with a Salmon
  outline and the sparkle icon, and asks first ("Summarize this report?").
- Records are told apart by a tinted status area (`billTone`, `TONE_CLASS` in
  `src/lib/bills/bill-status-line.ts`), not by borders, shadows or stripes. A
  stopped bill whose companion is still moving is light brown (`ochre-100`).
- Progress bars (`TRACK_FILL`) are soft behind a bold current step: a round point
  on cards, a full step in bill details. Blue while a bill is moving; red if it failed, rose if vetoed, brown if its companion is
  still moving, solid green once it is law. Steps not reached stay empty.
- The Companion badge is brown, like the note about a moving companion.
- Bill cards are one height: titles stay on one line and end in "…".
- Recommendations take a column only when there are bills to show; otherwise they
  are one row above the list. The column stays in view as the page scrolls. It
  never scrolls itself: it shows up to four cards, as many as fit
  (`lib/recommendations/fit-cards.ts`), and Refresh shows the next ones. Phones
  swipe the row sideways instead. Hidden, they come back from a filled button above the list.
- Content that changes in place cross-fades and never moves (Refresh, picking a
  topic); only things that open over the page (menus, sheets) slide as they fade.
- A change that rearranges the page (hiding recommendations) runs in `crossFade`
  (`lib/core/motion.ts`), so the old layout fades into the new one.
- A bill's path has four phase names everywhere (`PHASE_LABELS`): First chamber, Crossover, Conference, Governor. Signing and
  vetoes are steps of Governor. With no column header around it, a stage is named in full by `stageLabel` ("Crossover: 1st hearing set").
- The "Veto list" column holds bills that were vetoed and bills that may be; each card says which.
- A card's news panel carries the bright teal "New" tag (`<NewTag solid />`: `news`, white text) when the bill has had an update since you last opened it. The card also gets a thin bright ring (`news-bright`). Opening it clears both.
- The phase bar gives a column with unopened updates a bright segment and says "· 2 new" (a second line on phones).
- The "New" filter (`useNewBills`): a "4 new" button beside Filters on laptops, a switch in the filter sheet on phones. Bills opened while it is on stay listed until it is turned off. It is not saved between visits.
- On touch screens a card has one "More" button (`CardMenu`) with its tools as a named list, never small icons side by side.
- A search or filter that hides every card says "No bills match …" with a way to clear it. An empty column says "No matches here." while filtered, "No bills here yet." otherwise.
- The board waits for logged contacts (2 seconds at most) so cards never grow a button after they show.
- The back-to-top button never sits over a Track button: bottom middle below 1400px, and on phones only after scrolling up.
- The avatar's dot is Salmon for something unread, pale blue for an unfinished profile.
- Find Bills shows a bill's year only when the list mixes sessions.
- Never show sample data as if it were real. Leave the section out until it has some.
- The bar under the board (`phase-bar.tsx`) is a track cut into one segment per column,
  grouped by phase: segments on screen are filled and the phase you are at is bold.
  Laptops add how many bills each phase has.
- On phones, Filters is a solid Dark Blue button with the white sliders icon.
- Cards in a column go nearest deadline first (`lib/bills/board-order.ts`), stopped bills last.
- "Tracked by" shows only to members of an org. Everyone else gets the search box there.
  Take Action has the same switch and shares the choice, which is remembered ("Written by"
  on Drafts and Submitted).
- The board opens on the first column that has bills.
- Tags use one component (`tags/tag-chip.tsx`): `TagChip` to show one, `TagToggle` to
  switch one on or off. Offered colors and readable text come from `lib/tags/tag-colors.ts`.
- Every dialog is a bottom sheet on phones (swipe down, tap the handle or tap outside
  to close) and centered on laptops, never taller than the screen; the content
  scrolls. `DialogContent` and `AlertDialogContent` do this on their own: size
  them with `md:max-w-*` and lay out the inside with `bodyClassName`. Dialogs with
  tabs use `SwipeSheet` with `SheetHeading`, so the tabs stay put while a tab
  scrolls. Confirmations have no handle: they need an answer.
- The Tags button is solid Olive Green (`olive-deep`) with white text.
- Header tabs show the same icons on laptops (beside the label) as on phones (alone).
- On phones, bill details, Tags and the filters open in `SwipeSheet`: swipe the header
  down, tap the handle or tap the page above to close.
- A companion is named without its draft suffixes ("HB 1427", `plainNumber`); a
  bill's own card shows them smaller beside the number.
- A title in bill details is 18px, or 15px (16px on laptops) past 80 characters. It
  takes two lines at most, with "Show full title" under it.
- A new feature carries `NewTag` beside its name and on its button.
- Filters must fit a laptop screen: short fixed answers sit side by side, and lists
  that grow (sessions, stages, legislators, committees) are dropdowns.
- Badges are for the session year, Fiscal and Companion only (`BillBadges`).
- Section titles in bill details are 18px Franklin 800, the size of the bill title
  (`SectionTitle` in `src/components/bill-dialog/parts.tsx`); nothing is smaller than 13px.
- Timelines (`Timeline`, same file) are white cards on `paper-sunk`, joined by a
  thin line of dots.
- The tracker's spreadsheet (`kanban-spreadsheet.tsx`) answers four things per row: what
  the bill is, its stage, what's next, and the latest update. Nearest date first. It never
  scrolls sideways or squeezes the title: Committees drops out below 1400px, Tags below
  1280px and Latest update below 1120px, and phones get the same facts as a list. The step to take is a text link, and
  the filled Salmon button only when it is due within two days.
- The Admin page (`components/admin/`) is two lists: People and Bills. Each row
  says its facts in words with one or two actions beside them, and bills that need someone
  come first. A change saves without reloading the page; one that takes something away is
  confirmed first, naming who or what it affects.
- A card and a row get what a bill needs next from `billNextStep` (`lib/bills/next-step.ts`),
  so they always agree. Once a teammate has testified for a hearing, their name says so in
  green and the button becomes a plain "Add your own testimony", with no countdown.
- The contact button reads "Contact legislator" everywhere, or "Contact Governor" while the
  bill is with the Governor (`contactButtonLabel`). What to ask for is said beside it,
  and follows where the person stands (`contactAsk`). Never word an ask for a side nobody took:
  until they say, it is "Tell the Governor where you stand".
- A bill from a past session (`isSessionOver`) never offers to contact anyone or write testimony.
  Its details say "The 2026 session is over" instead.
- "Where you stand" is one private answer per person per bill (`usePositions`, `PositionPicker`).
  Ask for it with that picker, and read it from there, never from a draft.
- In the bill details the first step under What to do is a Salmon outline; it is filled, on
  sand, only when due within two days.
- Writing before a hearing is set is called "Start early" everywhere.
- A page with nothing to show uses `NoteCard`: what that means in one line, and the way on.
- Tracking a bill answers with what comes next: its hearing, and "Write testimony" when
  that is open (`useTrackBill`). Messages sit at the bottom of the screen on phones.
- A login page someone was sent to says what they were doing and on which bill.
- Both Take Action lists (Testimony, Contact legislators) use one row, `ActionRow`
  (`components/take-action/action-list.tsx`): where the bill stands on its phase colour, what
  it is, and one action whose link covers the row. Rows are grouped by what they wait on,
  the most pressing first, and the group's heading says it once. An unfinished draft with a
  hearing set stays under To write. The title panel stays Dark Blue; the filter that is on
  takes the list's colour: Salmon waits on you (To write, To contact),
  ochre is begun but unfinished (Drafts), green is done (Submitted, Contacted). Help is behind "How it works" in the title panel.
- The testimony writer (`app/bills/[id]/testimony`) opens with the hearing: who hears
  the bill, when, and when to send testimony by (`writer-hearing.ts`, `TestimonyHearing`).
  Its three steps are named tabs, and the next step is always at the bottom right. That
  button is Salmon only when testimony is due within two days. The last step's main
  button opens the Capitol site, and pressing it brings up "Did you send it?". Until then
  "Mark as submitted" stays quiet.
- The writer never assumes a side: it asks "Where do you stand?" and Review waits for the answer.
- The writer always says who can see the testimony ("Only you can see this", "Shared with …").
- The contact page (`app/bills/[id]/contact`) opens the same way (`LeadLine`): who to ask,
  for what, and by when. The people come next (`contact-people.tsx`), then the message
  (`contact-message.tsx`), beside them from `xl` up. After Email or Call, the person's own row
  asks "Did you send it?" and records a yes, with Undo. Only a yes is recorded, never a click.
- A message can't be sent unsigned: with no real name on file, the page asks for one.
- A testimony's position turns green for Support and With changes, red for Oppose, and blue for Comments (no side taken). The badges in lists match.
- Submitted testimony is a record: it opens as a page to read, on a green panel with the
  date, and "Move back to drafts" is the only way to edit it (the server refuses too).
- A message to a legislator is signed with the person's real name. If we don't have one,
  it can't be emailed or copied until they add it.
- On phones, page tools ("Bill info") sit in a bottom bar, never floating over content.
- Motion only fades (`APPEAR` in `src/lib/core/motion.ts`), so nothing jumps. The one exception:
  a page's blocks rise 8px into place, one after another, when you arrive (`RISE_IN`; Find Bills, Your Tracker, Take Action, Community).
  Loading shows `Bones` in the place and size of what is coming; `useHeldLoading`
  skips them when the answer is quick and stops them flickering.
- `olive-dark` is the help button's colour, and the Tags button on hover; nothing else's.

Page sections share these patterns:

- **Title panel** — `PageIntro` (`src/components/main/page-intro.tsx`): a
  panel in the section's colour, matching its page icon (Find Bills Olive Green,
  Take Action Dark Blue, Community Purple). The icon keeps its original
  colours on a white tile (`PageIcon`), then a kicker, a Franklin headline
  and one sentence, centred on the icon (level with its top on phones). The kicker says what the page
  is for in the bigger picture ("Take action · Speak up before the committee
  votes"), not just repeat its name. Take Action and Community have none. It shows from `md` (768px) up; phones hide it. Text on the panel is full white (the olive holds only 5.0:1).
  Page icons are the brand SVGs in `public/icons/pages/`; the header logo is
  `public/brand/foodplus-olive.svg`. Take
  Action and Community use it (Community with its search box inside, like Find
  Bills' `SearchIntro`). Counts go on the filters below it, not in the panel.
- **Calls to action** — starting or finishing something (new testimony, start
  testimony, contact) uses the Salmon `act` button; the quieter
  next step stays a Dark Blue text link. Follow is a teal outline and log in is
  teal: neither has a deadline.
- **Community** — for finding more bills to track, so each organization leads with the active bills
  you don't have, and Track is on every row. Tracking or following changes that row and moves
  nothing; the order is only worked out again on the next visit. A tracked bill says
  "On your board". Every organization's board has one header (`OrgBoardHeader`), your own included.
  Opened from a list, it starts with an arrow back to it. A number on Browse and on the board counts the same bills.
  A bill row says what the bill does. Soonest hearings come first, and each bill gets one row: an
  organization whose bills are higher on the page names them ("SB 2118 and HB 1610 are listed above").
  Following opens on what those organizations added in the last two weeks, then lists them.

### Public pages (`/` and `/learn`)

Built in `src/components/landing/` and `src/components/learn/` from the same tokens, at a
larger scale. Shared widths and the headline style are in `landing/layout.ts`.

- The first and last panels fill the window from 801px wide, so no neighbor peeks in. The landing
  opening and the beta panel sit on `ulu-900` (#15343d) for contrast; the header stays `primary`.
- On phones (under 640px) each landing panel fits one screen under the header or the stage bar, so
  an example plays in view with its words. The words are the same as on a laptop, only
  smaller; examples drop the parts the story doesn't need (`max-sm:hidden`, `trim`). Check new content
  at 390×664, a common iPhone with Safari's bars showing.
- The opening's wall of bills thins out stage by stage once, then rests with every bill lit at
  Introduced. With reduced motion it starts, and stays, that way.
- The header steps aside while the six stages scroll by, so the stage bar carries its own "Join the
  beta" button. The way to sign up should never be off screen for long.
- Shared links show `src/app/opengraph-image.png` (1200×630, words in `opengraph-image.alt.txt`).
  It repeats the headline, so remake it if the headline changes.
- Links down the page glide there (the one motion that isn't a fade), and moving between the
  signed-out pages (these two, Find Bills, Community, login) fades everything under the header
  (`main/page-fade.tsx`, `data-fades`). Both are off with reduced motion.
- Each section's content fades in once, the first time it is scrolled to (`landing/fade-in.tsx`). The
  colored ground behind it doesn't fade, and nothing slides. Off with reduced motion.
- `SiteHeader` is the header for signed-out visitors everywhere, Find Bills and Community
  included; members get `components/main/header.tsx`. Both take their look from
  `main/header-style.ts`, full width with the logo at the left edge.
- Example screens (`example-bits.tsx`, `stage-examples.tsx`, `board-example.tsx`) are drawn
  to look like the tracker but hold no data. Bills are always "HB 000" and labeled as examples.
  When the real component changes its look, update its example.
- The landing page's example board uses the tracker's own phase bar (`kanban/phase-bar.tsx`), and its
  board and spreadsheet views are always the same height.
- Learn's six basics each have a picture to try (`learn/basics-explorer.tsx`), and its six stages
  are one panel under a progress bar (`learn/stage-stepper.tsx`). The bill sliding along that bar
  is movement on purpose: it shows progress. It jumps with reduced motion.
- Learn's questions and words open with a short drop and fade (`learn/disclosure.tsx`), instant with
  reduced motion.
- Say it in plain words: "negotiators" (conferees), "board" (Kanban), "needs a hearing".

## Avoid

Inter/Geist/system-font-only UIs, display fonts without the ʻokina, bubbly
20px+ corners on cards, coloured left-border cards, gradient or sparkle "AI" badges
(the sparkle on the Summarize button is the one exception),
emoji in the interface, and more than one `act` button in view.
