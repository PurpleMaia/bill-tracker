# Companion bills: don't let a dead twin hide a live measure

Date: 2026-12-08 · Branch: `fix/companion-bills`

## Why

Hawaiʻi measures are often introduced as a companion pair (e.g. HB 123 / SB 456).
Usually only one is advanced; the other misses a deadline and our deadline script
sets `bills.dead = true`. An org tracking the stalled twin then sees a grayed
"Failed" card on its board, while the same policy keeps moving (sometimes to law)
under the companion's number. The friction: orgs stop paying attention and miss
when the measure is actually moving.

`bills.dead` is still *correct* for that bill number — HB 123 did fail. The fix is
to answer a second question, "is the measure still alive under its companion?",
and surface it on the card.

## Goals

- A dead tracked bill whose companion is alive no longer reads as "Failed" on the
  board. It shows a chip naming the companion and its live stage, linking to it.
- One click lets a signed-in user start tracking the companion.
- Companions are scraped from the Capitol site by `bill-scraper` and stored.

## Non-goals

- Merging a pair into one card, or deriving one bill's status from the other's
  (approach C, rejected below).
- Changing `bills.dead`, `bills.bill_status`, `org_bills`, or `deriveBillStatus`.
- Notifications / hearing reminders for the companion beyond what tracking it gives.
- Detecting "vehicle" / gut-and-replace bills the Capitol doesn't list as companions.

## Anti-goals

- Hiding that the tracked bill number itself failed. The "Why?" explanation must
  still be reachable; we soften the card, we don't lie about it.
- Auto-tracking anything on the user's behalf.

## Approaches

| | Approach | Trade-off |
|---|---|---|
| **A (picked)** | Chip on the dead card: "Moving as SB 456 · <stage>", links to it; Failed styling dropped | Smallest; fixes the "looks failed" friction. Org isn't tracking the companion, so no reminders for it. |
| **B (picked, as a button on A's chip)** | "Track SB 456" one click | Closes the missed-hearing gap only when someone clicks. |
| C (rejected) | Pair = one card following the further-along bill | Smoothest UX but rewires derived status, `org_bills`, testimony targets (hearings are per bill number) and analytics. Revisit only if pairs prove very common. |

Jaden picked A with B's button.

## Design

### 1. Data (migration in this repo; written by `bill-scraper`)

New column `bills.companions jsonb NULL` — an array of
`{ "bill_number": "SB456", "year": 2025 }`, bill number normalized the same way as
`bills.bill_number`, **year taken from the companion link itself** (Capitol links carry
`&year=`), not assumed equal to the row's year — in the second year of a biennium the
two may differ. NULL = not scraped yet; `[]` = scraped, no companion. *(My call: a
column over a join table — companions are a short per-bill list, and the companion row
may not exist in our DB yet, so a FK table buys little.)*

**Match symmetrically.** The cron scrapes `advreport.aspx?...&active=true` ("bills with
action taken"), so a twin that stalled may never be re-scraped and its own
`companions` may stay NULL. The read path therefore pairs bills when *either* side
lists the other: `dead.companions ∋ live` OR `live.companions ∋ dead`. Since the live
twin is always re-scraped, that one side is enough. *(My call; it removes the need to
verify what `active=true` drops.)*

Cross-repo impact: this adds a scraper-populated column. Flag it to the `bill-scraper`
side; nothing is renamed or dropped.

### 2. Scraper (`bill-scraper`)

The Capitol list page the scraper already parses has a **Companion** column
(`server/tests/fixtures/bill-list-www.html`), and the individual measure page has
`companionLabel` (`server/services/scraping/__fixtures__/hawaii-data-test.html`,
e.g. `<a href='...billtype=HB&billnumber=967&year=2025'>HB967</a>`). Parse it in
`all-bills.js` (and `individual-bill.js` for single refreshes), normalize, write
`bills.companions`. Multiple companions are possible → array. Write it on **both** the
insert and the update path (`all-bills.js` ~line 221), or existing rows never get it.

### 3. Read path (this repo)

In the bills query that feeds the board (`src/db/queries/bills-read.ts`), for rows
with `dead = true`, resolve companions (symmetric match above, by `(bill_number,
year)`) and return a small summary on the client `Bill`:

```ts
companion?: { id: string; bill_number: string; bill_status: BillStatus | null;
              dead: boolean; archived: boolean } | null
```

Pick the *live* companion (not dead; prefer non-archived; if several, furthest
`bill_status`). Only attach when one is live. Mapper in `bill-mappers.ts`.
Companion not in our DB → no chip (can't show its stage). One batched lookup per
board load, not per card.

Pure helper `pickLiveCompanion()` in `src/lib/bills/companions.ts`, unit-tested.

### 4. Card (`src/components/kanban/kanban-card.tsx`)

When `bill.dead && bill.companion`:
- Drop the destructive tint and `deadDim` graying.
- Replace the "Failed | Why? ›" pill with a chip: icon + "Moving as **SB 456** ·
  <stage label>" (stage label from existing `stage-labels.ts`). Chip opens the
  companion's details dialog. No colored left-edge strip (house rule).
- A small "Why did HB 123 stop?" link stays reachable (in the chip's popover or the
  details dialog) so the original failure isn't hidden.
- Board sort (`kanban-board.tsx:349`): treat such a bill as alive for the
  "dead sinks to bottom" rule.
- Column placement unchanged (still the tracked bill's own status).

Same chip in the bill details dialog header and the spreadsheet view's status cell.

**Public boards too** (Jaden's decision): the public food-related board
(`getAllFoodRelatedBills`), Community org boards and `/embed/[slug]`
(`getOrgBoardContents` in `src/db/queries/org-board.ts`). Put the companion lookup in
one shared query helper that all three paths call, so they can't drift. On public
boards the chip is read-only (no Track button for signed-out viewers; the existing
"other org's board" rules apply when signed in). On `/embed` the chip only links out to
the companion on the main site, since the embed has no dialog or tracking. The
companion may not be food-related; it still shows, because it's the same measure.

### 5. "Track SB 456" button (tracker and own-org boards only)

In the chip's popover: **Track SB 456**. Hidden when signed out, or when the
companion is already on *this board* (on an org board: anyone in the org tracks it;
personal: the user does) — the chip itself still shows. Uses the existing track-bill
flow / data-client op (no new transport). Copies the original bill's **tags** in the
current tenant only if the user passes `canApplyTags` (workers and admins can, per
`role-views.md`); otherwise it tracks without tags.

The chip's stage label: the org's own `org_bills` status for the companion when the
org already tracks it (matches the rest of the org board), else its public
`bills.bill_status`. *(My calls.)* Status is **not** copied:
the companion's `org_bills` row is seeded the normal way from its own
`bills.bill_status` (the dead twin's status would be wrong for it). The original
card is left on the board; the user removes it if they want. *(My calls.)*

### Constraints

- Auth/tenant scoping as usual: tag copy is tenant-filtered; tracking goes through
  the existing guarded action/route.
- `src/lib` stays DB-free; query in `db/queries`.
- Until the scraper backfills `companions`, nothing changes visually.

## Left to the builder

- Exact chip wording/icon, popover vs. inline button layout.
- Whether to also show an informational "Companion: SB 456" on *alive* cards (cheap
  once the data exists; off by default).
- Backfill: a one-off scraper run over current-session bills.
