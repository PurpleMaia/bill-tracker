# Plain-language bills — design

**Date:** 2026-12-08
**Status:** Draft, awaiting review
**Branch:** `feat/simple-descriptions`

## Goal

Make it obvious what a bill actually *does*, using AI to translate legislative text
while keeping AI usage low:

- **Generate once, share with everyone.** A user on the "Generate & view" setting triggers a summary; it is
  cached and every viewer sees it (except people who explicitly turned AI off).
- **Nothing generates on its own.** Generation only happens on an explicit click by an
  user on "Generate & view". Rendering a card or dialog never calls the LLM.
- **Works without AI.** The non-AI path (lead with the Legislature's description) is the
  baseline everyone gets.

Out of scope: org-curated impact headlines (considered and dropped).

## 1. Card layout (no AI required)

The card currently leads with the cleaned title ("Farm-to-School Procurement") and puts
the description under it in muted text. Flip it:

```
HB1494 · [Taxation]                  ← topic label: "RELATING TO" title, cleaned
Establishes a farm to school grant   ← headline (the card shows nothing else
program.                                from the description)
```

The rest of the description is **not** on the card; it lives in "What this bill does"
in the bill details dialog (§2), which shows the full description when there is no AI
summary to show.

**Headline precedence** (pure function in `src/lib/bills/`, extending/replacing
`formatBillHeadline` in `src/lib/core/utils.ts`):

1. The viewer's personal nickname (`user_bill_preferences.nickname`)
2. AI headline of the **latest** version, if cached and the viewer may see AI (§3)
3. First sentence of `bills.description`
4. Cleaned `bill_title` (when the description is empty)

**Topic label:** the existing "RELATING TO" stripping, rendered as a small label next to
the bill number. Hidden when it would duplicate the headline (fallback 4).

Sentence splitting must handle abbreviations common in descriptions ("U.S.", "Haw. Rev.
Stat.", "No.") — unit-test against real descriptions. Before implementing, sample
30–50 `bills.description` values to confirm they are mostly verb-led action lists.

## 2. The latest version drives the headline and "What this bill does"

"Latest" = `sortVersions()` (`src/lib/versions/bill-versions.ts`, legislative order) —
the same ordering the briefing and versions panel use.

| Surface | If latest version has an AI summary the viewer may see | Otherwise |
|---|---|---|
| Card headline | `bill_versions.ai_headline` | First sentence of description |
| "What this bill does" (`bill-description.tsx`) | `bill_versions.ai_summary`, with the official description one click away ("Official description") | Full `bills.description` |

- **One LLM call per version produces both.** Bump the document prompt to `v2` and
  have it return `{ headline, summary }` (JSON). The headline is ~8–12 words, verb-led,
  stating the real-world consequence (same grounding rules as the summary). The
  `DOCUMENT_SYSTEM_PROMPT` already leads with consequence, so this is an addition, not
  a rewrite.
- **Amendments:** a new version starts with no summary, so the surfaces fall back to the
  description until someone summarizes the new version. An older version's AI summary
  is **never** presented as the current one. The "What this bill does" section may show
  a quiet link: "AI summary available for HD1 (an earlier version)".
- **Generating from "What this bill does":** "Generate & view" users get a "Summarize in plain
  language" button there, which summarizes the latest version (same action as the
  versions panel — one cache).
- Existing `v1` summaries have no headline. They still show as the summary; the headline
  falls back to the description until the version is re-summarized. No bulk backfill
  (that would spend AI usage nobody asked for).

**Open with scraper side:** whether `bills.description` is updated when a bill is amended
(determines how current the non-AI fallback is). Not visible from this repo.

## 3. AI consent becomes a three-position setting

`ai_opt_in` (boolean, default false) cannot express "show me what others generated, but
don't generate with my account". Replace it with a three-position preference:

| Position | Value | Can generate | Sees cached AI summaries |
|---|---|---|---|
| Left | `generate` | yes | yes |
| Middle (default; also signed-out viewers) | `view` | no | yes, with indicator |
| Right | `off` | no | **no** — official text only |

- **Settings UI** (`settings-dialog.tsx`): replace the switch with a three-stop slider
  (or segmented control styled as one), left → right: "Generate & view", "View only",
  "Off". Each stop has one line of helper text, e.g.
  - Generate & view — "Create plain-language summaries. Everyone else can see them too."
  - View only — "See summaries others created. Don't use AI with my account."
  - Off — "Hide all AI summaries. Show official text only."
  The control must be keyboard-operable (arrow keys) and labelled for screen readers;
  a Radix/shadcn `Slider` with 3 steps or a `ToggleGroup` both fit.
- **Storage:** new migration on `user_preferences`: `ai_preference` enum
  `generate | view | off`, NOT NULL DEFAULT `view`. Drop `ai_opt_in` in the same
  migration (the down path restores it from `ai_preference = 'generate'`). Update
  `UserPreferences`, `PreferencesPatch`, `DEFAULT_PREFERENCES`, `getUserPreferences`,
  the preferences validator, and the preferences tests.
- **Migrating existing rows:** `ai_opt_in = true` → `generate`; `false` → `view`. A
  `false` almost always means "never touched" (a row is created when *any* preference
  is saved), and the old switch only controlled generating with one's own account.
- **Server:** `requireAiOptIn` checks `generate`. A new pure helper
  `canViewAiSummaries(pref | null)` in `src/lib/` (true for `generate`, `view`, and
  signed-out) is used by every read path.
- **Enforce on the server, not just the client.** For `off` users, read paths
  (bill details, versions, reports, diff cache lookups) should omit `ai_summary` /
  `ai_headline` from the response, not merely hide them in the UI. For the card list
  (`getBills`), include the AI headline only when the viewer may see it.

## 4. Applies to the report and diff panels too

- **Reports / versions** (`report-summary.tsx` `SummarySection`): today it hides
  everything unless opted in. New behavior per §3 — `view` sees the cached summary
  with the indicator; `off` sees "AI summaries are off"; `generate` sees the summary or the
  Summarize button.
- **Diffs** (`version-diff-accordion.tsx`): diff summaries are **not persisted today**
  (`summarizeDiffAction` regenerates on every click, visible only to the clicker). Add a
  shared cache:
  - New table `version_diff_summaries` (`older_version_id`, `newer_version_id`,
    `ai_summary`, `model`, `summary_prompt_version`, `summary_generated_at`; unique on
    the pair; FKs to `bill_versions` with `ON DELETE CASCADE`).
  - `summarizeDiffAction`: cache hit → return without inference; miss → generate and
    persist (same rule as `db/queries/summaries.ts`: a row with a summary is a hit;
    regenerate by deleting).
  - The comparison view loads any cached diff summary for the pair and renders it per §3.
- This also cuts AI usage: the same diff is never summarized twice.

## 5. AI indicator and the "turn on AI" path

**Indicator** (shared component, used on the card headline, "What this bill does",
reports, and diffs): a small "✦ AI summary" chip. Tooltip: "Written by AI from
\<version label\>. It can make mistakes — the official text is the authority." with a
link to the source document.

On the card, the indicator is a compact icon (the card is already dense) with the same
tooltip.

**Call to action in "What this bill does"** (below the text):

| Viewer | Shown |
|---|---|
| Signed out | "Sign in to create AI summaries" |
| `view`, summary shown | "AI summary · Switch to Generate & view to create summaries yourself →" |
| `view`, no summary | "Want a plain-language version? Switch to Generate & view →" |
| `off` | "AI summaries are off · Change in Settings →" |
| `generate`, no summary | "Summarize in plain language" button |

Each "→" link opens the Settings dialog focused on the AI slider.
Settings is currently opened from the header, so this needs a small shared opener
(context or event) so the bill dialog can open it.

## 6. Usage controls (unchanged, restated)

- Generation: `generate` users only, by explicit click, server-checked.
- Every generated artifact is cached on its row and shared; never regenerated on view.
- Existing per-key rate limits in `llm.ts` stay.
- No background or bulk generation.

## Schema changes (flag to `bill-scraper`)

- `bill_versions.ai_headline` (text, nullable) — scraper-owned table, additive column.
- `version_diff_summaries` — new table, app-owned.
- `user_preferences.ai_preference` — app-owned.

All additive; nothing the scraper writes is renamed or dropped. Run
`pnpm codegen` after the migration and update `docs/db/schema.md`.

## Docs to update

`docs/db/schema.md`, `docs/architecture/ARCHITECTURE.md` (bill headline/description
sources, AI consent), `docs/logic/board-population/role-views.md` if it describes AI
visibility.

## Testing

Pure unit tests in `src/lib/__tests__/`:
- headline precedence and topic label (nickname, AI headline gated by consent,
  description first sentence incl. abbreviations, title fallback)
- `canViewAiSummaries` for generate / view / off / signed-out
- preference defaults and migration mapping
- latest-version selection when only an older version has a summary

## Decisions log

- Org-curated impact headlines: dropped.
- AI preference: three-position slider (generate / view / off), default `view`;
  existing `false` rows migrate to `view`.
- Card shows the headline only; the full description lives in "What this bill does".
- Consent rules apply equally to card headlines, "What this bill does", reports and diffs.
- Implementation: `user_preferences.ai_opt_in` is kept (no longer read) instead of
  dropped in 000043, so a build still running the old code keeps working during
  deploy. Drop it in a later migration.
- Implementation: only the kanban card and the bill dialog header use the new
  headline. Search and recommendation cards keep `formatBillHeadline()` for now
  (search highlights query matches in the description).
- Follow-up (prompt v3): the v2 headline ("one consequence, ≤ 12 words") covered
  only one provision (e.g. SB903 restructures the Public Land Trust working group
  AND appropriates money to OHA). v3 ranks changes (money > bodies created or
  restructured > requirements > procedure), names the top 1–3 in a ≤ 90-character
  headline, bolds key phrases, and adds a "Key terms" list — the one place the
  model may say in general terms what a named body or concept is.
- Follow-up: outdated version summaries can be refreshed by a "Generate & view"
  user (one click, server-checked against the stored prompt version).
- Follow-up: generating a version summary in the dialog updates the board card's
  headline immediately (`updateBill`).
- Revision (supersedes §1 card layout): without an AI headline, cards show the
  cleaned "RELATING TO" title with the description under it (as before this
  feature). With an AI headline, the headline replaces the description and the
  title becomes a topic label. No sparkle icon; headlines are never truncated.
  Find Bills and recommendation cards use the same headline.
- Personal nicknames: users can nickname bills they track (dialog header);
  stored in `user_bill_preferences`, overlaid on every bill read. Tracking is
  pitched with "…and give it your own nickname".
