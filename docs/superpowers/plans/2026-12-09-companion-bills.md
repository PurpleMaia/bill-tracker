# Companion Bills Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A dead tracked bill whose companion is still alive shows "Moving as SB 456 · <stage>" instead of "Failed", on the tracker and on public boards, with a one-click "Track SB 456" on your own boards.

**Architecture:** `bill-scraper` saves each bill's Capitol companions into a new `bills.companions` jsonb column. This app pairs dead bills with live companions in one batched query inside `getAdditionalBillData` (which feeds every board path), attaches a `companion` summary to the client `Bill`, and a new `CompanionChip` replaces the Failed pill when it is present.

**Tech Stack:** Next.js 15, TypeScript, Kysely/Postgres, Vitest; scraper is Node (cheerio, `node --test`).

**Spec:** `docs/superpowers/specs/2026-12-08-companion-bills-design.md`

## Global Constraints

- `bills.dead`, `bills.bill_status`, `org_bills`, `deriveBillStatus` are NOT changed.
- `bills.companions`: jsonb array of `{ "bill_number": "SB456", "year": 2025 }`; NULL = not scraped, `[]` = none. Year comes from the companion link's `year=` param.
- Pairing is symmetric: A pairs with B if A lists B **or** B lists A.
- Never hide that the tracked bill failed: the original bill's failure explanation stays reachable from the chip.
- No colored left-edge accent strips on cards; state goes in chips/icons.
- Track button: own boards only (tracker / own org). Copies the original's tags only if `canApplyTags(orgRole)`; never copies status.
- `src/lib` stays DB-free; queries go in `src/db/queries`. No `'use server'` in `db/queries`.
- Do NOT run `pnpm migrate:*` or `pnpm codegen`; write migration files and hand-edit `src/db/types.ts`, then tell the user to apply.
- Verify each app task with `pnpm typecheck && pnpm test`; run `pnpm build` before the final commit.

## Review Focus

1. Both twins dead → no chip; card keeps the normal Failed pill. (Task 2 test)
2. Companion became law (`governorSigns` / `lawWithoutSignature`), often also `archived` → chip reads "Became law as SB 456", not "Moving as". (Task 2 test)
3. Number formatting drift (`"SB 456"`, `"sb456"`, `"SB456 SD1"`) between `companions` and `bills.bill_number` → still pairs. (Task 2 test)
4. A bill listing itself, a malformed/NULL `companions` value, or a companion not in our DB → no chip, no crash. (Task 2 tests)
5. A board with many dead bills → still exactly one companion query per board load, not one per card. (Task 3 requirement, reviewer checks)

---

### Task 1: Schema column

**Files:**
- Create: `src/db/migrations/000042_add_bill_companions.up.sql`, `000042_add_bill_companions.down.sql`
- Modify: `src/db/types.ts` (`Bills` interface), `docs/db/schema.md` (bills table)

**Interfaces:**
- Produces: `Bills.companions: Json | null` (use the `Json` type `types.ts` already defines; if none, `unknown`).

- [ ] **Step 1:** Up: `ALTER TABLE bills ADD COLUMN IF NOT EXISTS companions jsonb;` with a header comment saying `bill-scraper` writes it and the shape. Down: `ALTER TABLE bills DROP COLUMN IF EXISTS companions;`
- [ ] **Step 2:** Add `companions` to `Bills` in `src/db/types.ts` (alphabetical, matching codegen style). Document the column in `docs/db/schema.md`, and add it to the list of scraper-populated columns there.
- [ ] **Step 3:** `pnpm typecheck` → passes.
- [ ] **Step 4:** Commit `feat: add bills.companions column`.

---

### Task 2: Pure pairing logic

**Files:**
- Create: `src/lib/bills/companions.ts`
- Modify: `src/lib/bills/derived-status.ts` (export a rank helper)
- Modify: `src/types/legislation.ts` (add `BillCompanion`, `Bill.companion`)
- Test: `src/lib/__tests__/companions.test.ts`

**Interfaces:**
- Produces, in `src/types/legislation.ts`:
  ```ts
  export interface BillCompanion { id: string; bill_number: string; year: number | null; status: string; enacted: boolean; }
  // on Bill:
  companion?: BillCompanion | null;
  ```
- Produces, in `src/lib/bills/derived-status.ts`: `export function statusRank(status: string | null): number` (EXTENDED_INDEX lookup, 0 when unknown).
- Produces, in `src/lib/bills/companions.ts`:
  ```ts
  export interface CompanionRef { bill_number: string; year: number | null }
  export interface CompanionCandidate { id: string; bill_number: string | null; year: number | null; dead: boolean; archived: boolean; bill_status: string | null; companions: unknown }
  export function normalizeCompanionNumber(n: string | null | undefined): string   // uppercase, strip spaces and HD/SD/CD suffixes: "sb 456 SD1" → "SB456"
  export function parseCompanionRefs(raw: unknown): CompanionRef[]               // tolerant: non-array / bad entries → dropped
  export function isPair(a: CompanionCandidate, b: CompanionCandidate): boolean  // symmetric, ignores self (same id or same number+year)
  export function pickLiveCompanion(dead: CompanionCandidate, candidates: CompanionCandidate[]): CompanionCandidate | null
  export const ENACTED_STATUSES: readonly string[] = ['governorSigns', 'lawWithoutSignature'];
  export function hasLiveCompanion(bill: { dead: boolean; companion?: unknown }): boolean // dead && !!companion
  export function companionHeadline(c: BillCompanion): string  // "Became law as SB 456" | "Moving as SB 456"
  ```
  Refs match on normalized number and equal `year`. If a ref's `year` is null, it matches any year.

- [ ] **Step 1: Write failing tests** in `companions.test.ts`:
  - `normalizeCompanionNumber('sb 456 SD1') === 'SB456'`; `('HB48 HD2 SD1 CD1') === 'HB48'`.
  - `parseCompanionRefs(null)`, `('x')`, `([{foo:1}])` → `[]`; `([{bill_number:'SB456',year:2025}])` → one ref.
  - `isPair`: true when only A lists B; true when only B lists A; false when the years differ; false for a bill listing itself.
  - `pickLiveCompanion`: returns null when every candidate is dead (Review Focus 1); prefers non-archived over archived; among live candidates picks the highest `statusRank`; an archived companion at `governorSigns` is returned when it's the only live one (Review Focus 2); a `"sb 456"` ref pairs with a `"SB456"` row (Review Focus 3); a malformed `companions` → null, no throw (Review Focus 4).
  - `companionHeadline({...status:'governorSigns', enacted:true, bill_number:'SB456'})` → `'Became law as SB 456'`; for a non-law status → `'Moving as SB 456'` (with a space inserted between letters and digits).
  - `hasLiveCompanion({dead:true, companion:{...}})` true; `({dead:false, companion:{...}})` false; `({dead:true, companion:null})` false.
- [ ] **Step 2:** `pnpm vitest run src/lib/__tests__/companions.test.ts` → FAIL (module not found).
- [ ] **Step 3:** Implement the interfaces above. Export `statusRank` from `derived-status.ts`. Add the types to `legislation.ts`.
- [ ] **Step 4:** Run the test → PASS. Then run `pnpm test && pnpm typecheck` → pass.
- [ ] **Step 5:** Commit `feat: pure companion-bill pairing helpers`.

---

### Task 3: Attach companions to board bills

**Files:**
- Create: `src/db/queries/companions.ts`
- Modify: `src/db/queries/bills-read.ts` (`getAdditionalBillData`, ~line 241)
- Modify: `src/db/queries/bill-mappers.ts` (`AdditionalBillData`, `convertDataToBillShape`)

**Interfaces:**
- Consumes: Task 2 `pickLiveCompanion`, `parseCompanionRefs`, `normalizeCompanionNumber`, `ENACTED_STATUSES`, `BillCompanion`.
- Produces: `export async function getLiveCompanions(billIds: string[], tenantId?: string): Promise<Record<string, BillCompanion>>`. The result is keyed by the dead bill's id. `getAdditionalBillData` returns it as `companions`, and `convertDataToBillShape` sets `bill.companion = additionalData.companions?.[bill.id] ?? null`.

- [ ] **Step 1:** Implement `getLiveCompanions` in a fixed number of queries, however many bills are passed (Review Focus 5):
  1. Select `id, bill_number, year, dead, archived, bill_status, companions` for `billIds` where `dead = true`. If none, return `{}`.
  2. Select candidates where `dead = false` and either (a) `bill_number` is in the normalized forward refs of those dead rows (match `year` in JS afterwards), or (b) `companions @> '[{"bill_number": X, "year": Y}]'` for any dead row. Use Kysely `eb.or([...])` with the `@>` operator, and pass the jsonb value as a parameter via `sql` (already imported in `bills-read.ts`). No string-built SQL.
  3. If `tenantId` is set, select `org_bills.bill_id, bill_status` for the picked companion ids in that tenant. `status` = the org status if present, else the public `bill_status`. `enacted` = `ENACTED_STATUSES.includes(public bill_status)`.
  4. For each dead row, call `pickLiveCompanion` and map the result to a `BillCompanion`.
- [ ] **Step 2:** Call it from `getAdditionalBillData` (always, not gated on `includeTrackedBy`, since companions are public data) and wire it through `AdditionalBillData` and `convertDataToBillShape`. Confirm that `getAllTrackedBills`, `getAllFoodRelatedBills` and `getUserTrackedBills` all reach `getAdditionalBillData`. Org boards and `/embed` use `getAllTrackedBills` via `getOrgBoardContents`, so all three boards are covered. If one of those functions doesn't call it, add the call.
- [ ] **Step 3:** `pnpm typecheck && pnpm test` → pass.
- [ ] **Step 4:** Commit `feat: attach live companion to dead board bills`.

---

### Task 4: Companion chip on cards, dialog, spreadsheet

**Files:**
- Create: `src/components/kanban/companion-chip.tsx`
- Modify: `src/components/kanban/kanban-card.tsx` (dead tint ~344, `deadDim` uses ~426/432, `FailedWhyPill` ~623)
- Modify: `src/components/kanban/kanban-board.tsx:349` (sort)
- Modify: `src/components/kanban/bill-details-dialog.tsx` (header), `src/components/kanban/kanban-spreadsheet.tsx` (status cell)
- Modify: `src/components/boards/read-only-org-board.tsx` / `embed-board-view.tsx` (link-out mode)
- Test: extend `src/lib/__tests__/companions.test.ts` only if new pure logic appears.

**Interfaces:**
- Consumes: `Bill.companion`, `companionHeadline`, `hasLiveCompanion`, `stageLabel` (`src/lib/bills/stage-labels.ts`), `withBillParam` (`src/lib/bills/bill-dialog-url.ts`).
- Produces:
  ```ts
  export function CompanionChip(props: {
    bill: Bill;                         // the dead tracked bill; bill.companion non-null
    onOpenCompanion?: () => void;       // in-app: set ?bill=<companion.id>
    linkOutHref?: string;               // embed: `/?bill=<companion.id>`, opened in a new tab
    onShowWhy: () => void;              // opens the original bill's details (its failure explanation)
    onTrack?: () => Promise<void>;      // present only where tracking is allowed and the companion isn't on this board
  }): JSX.Element
  ```
  KanbanCard gains `onTrackCompanion?: (bill: Bill) => Promise<void>` and `companionOnBoard?: boolean`.

- [ ] **Step 1:** Build `CompanionChip`. Use a pill like the Failed one but in neutral/primary tokens, with an icon (e.g. `ArrowRightLeft`), the text `companionHeadline(...)`, and, when not enacted, `· {stageLabel(companion.status)}`. Clicking opens a popover with three entries: "Open SB 456" (`onOpenCompanion`, or an `<a target="_blank" rel="noopener">` when `linkOutHref` is set), "Track SB 456" (only when `onTrack` is set; disable it while the call is pending), and "Why did HB 123 stop?" (`onShowWhy`). Stop click propagation the way `FailedWhyPill` does, so the card doesn't open.
- [ ] **Step 2:** In `kanban-card.tsx`, compute `const movingOn = hasLiveCompanion(bill)`. When it's true, drop the destructive tint and every `deadDim`, render `CompanionChip` instead of `FailedWhyPill`, and show the normal hover-revealed corner controls instead of the failed-card ones. `onShowWhy` = `onCardClick(bill)`. `onOpenCompanion` = push `withBillParam(location.search, bill.companion.id)` via the router. Pass `onTrack` only when `onTrackCompanion && !companionOnBoard`.
- [ ] **Step 3:** In the `kanban-board.tsx:349` sort, treat `hasLiveCompanion(b)` as alive. Pass `companionOnBoard = bills.some(x => x.id === bill.companion?.id)` down through `kanban-column.tsx` to the card, the same way `isTracked` flows.
- [ ] **Step 4:** In the details dialog header and the spreadsheet status cell, show `CompanionChip` (no `onTrack`) when `hasLiveCompanion(bill)`. The dialog's own dead explanation stays as it is.
- [ ] **Step 5:** On `/embed`, the cards get `linkOutHref` instead of `onOpenCompanion`. Find the simplest place to make that switch: `ReadOnlyOrgBoard` already knows it's in embed mode via its props. If it doesn't, add a `linkOutCompanions?: boolean` prop set by `embed-board-view.tsx`. Check that `/?bill=<id>` opens the dialog on the main site (`url-bill-details-dialog.tsx`, which is driven by `?bill=`), including for a bill that isn't on that board.
- [ ] **Step 6:** `pnpm typecheck && pnpm test && pnpm lint` → pass.
- [ ] **Step 7:** Commit `feat: show live companion instead of Failed on board cards`.

---

### Task 5: "Track SB 456" on own boards

**Files:**
- Modify: `src/components/kanban/kanban-board.tsx` (own-board handler), possibly `src/hooks/contexts/bills-context.tsx`

**Interfaces:**
- Consumes: `data.bills.trackBillById({ billId, tenantId })` and `updateBillTagsAction({ billId, tagIds, tenantId })` from `src/app/actions/tags.ts`, `canApplyTags` from `src/lib/auth/permissions.ts`, and `refreshBills()` from bills-context.
- Produces: the `onTrackCompanion` handler, passed only when `boardMode === 'own'` and the user is signed in.

- [ ] **Step 1:** Implement the handler:
  1. Call `trackBillById({ billId: bill.companion.id, tenantId })`.
  2. If `tenantId`, `canApplyTags(orgRole)` and `bill.tags?.length`, then call `updateBillTagsAction({ billId: companion.id, tagIds: bill.tags.map(t => t.id), tenantId })`.
  3. Call `refreshBills()`.
  4. Toast "Now tracking SB 456" on success, or the error message on failure.

  Don't copy status: tracking seeds `org_bills` from the companion's own `bills.bill_status`. Check that `trackBillById` does exactly that, and leave it alone if it does. Get `tenantId` and `orgRole` the same way the card's existing tag selector does.
- [ ] **Step 2:** On public, active-board and embed boards, don't pass `onTrackCompanion`.
- [ ] **Step 3:** `pnpm typecheck && pnpm test` → pass.
- [ ] **Step 4:** Commit `feat: one-click track companion bill`.

---

### Task 6: Scraper saves companions (`bill-scraper` repo)

> Ask the user which `bill-scraper` checkout and branch to use before starting. `../bill-scraper` and `../scraper-worktree` both exist, and you must not switch branches in a worktree you weren't pointed at.

**Files (in bill-scraper):**
- Modify: `server/services/scraping/all-bills.js` (`parseBillListHtml` ~line 22, the save update ~221 and insert ~270 paths)
- Modify: `server/services/scraping/individual-bill.js` (~line 110 metadata, insert/update writes ~130/180/215)
- Test: `server/tests/parseBillListHtml.test.js`, new `server/tests/parseCompanions.test.js`

**Interfaces:**
- Produces: `export function parseCompanionLinks($, $container): Array<{ bill_number: string, year: number | null }>` in `all-bills.js`. It reads each `a[href]` in the container and builds `bill_number` = `billtype + billnumber`, run through `normalizeBillNumber`. If the href params are missing, it falls back to the link text. `year` is `Number(year param)`, or null.

- [ ] **Step 1: Failing tests:**
  - In `parseBillListHtml.test.js`, the fixture row with `SB707` → `companions` equals `[{ bill_number: 'SB707', year: 2026 }]`, and the first row (empty cell) → `[]`.
  - In `parseCompanions.test.js`, load `server/services/scraping/__fixtures__/hawaii-data-test.html`, select `#MainContent_ListView1_companionLabel_0`, and expect `[{ bill_number: 'HB967', year: 2025 }]`.
- [ ] **Step 2:** `npm test` → those FAIL.
- [ ] **Step 3:** Implement `parseCompanionLinks`. In `parseBillListHtml`, read the 6th cell (`td:nth-child(6)`) into `companions`. In `individual-bill.js`, read `#MainContent_ListView1_companionLabel_0`. Write `companions: JSON.stringify(...)` (or the driver's jsonb form, matching how other jsonb columns are written in this repo) on **both** the update and the insert path in both files.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: scrape companion bills into bills.companions`. Tell the user the app migration (Task 1) has to be applied before this scraper change is deployed, or the writes fail on the missing column.

---

### Task 7: Docs and final verification

**Files:**
- Modify: `docs/architecture/ARCHITECTURE.md` (feature → file map; add a "Companion bills" note under Bill status explaining that `dead` is per-number and the companion chip is display-only)

- [ ] **Step 1:** Update the doc.
- [ ] **Step 2:** `pnpm typecheck && pnpm test && pnpm build` → all pass.
- [ ] **Step 3:** Commit `docs: companion bills`.
- [ ] **Step 4:** Tell the user the next manual steps. In this repo they run `pnpm migrate:up l` and `pnpm codegen` (to confirm the hand-edited type). Then deploy the scraper, then run a scraper backfill so existing rows get `companions`.
