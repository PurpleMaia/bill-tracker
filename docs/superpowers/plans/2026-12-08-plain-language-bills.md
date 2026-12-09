# Plain-language bills Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cards lead with what a bill does; AI headlines/summaries of the latest version are generated once by opted-in users and shared with everyone who hasn't turned AI off.

**Architecture:** Pure helpers in `src/lib/ai/ai-preference.ts` (consent) and `src/lib/bills/bill-headline.ts` (headline/topic/description split, latest-version pick, model-output parsing). One additive migration (`000043`). Server read paths strip AI text for `off` viewers; generation stays behind `requireAiGenerate` (was `requireAiOptIn`).

**Tech Stack:** Next.js 15, Kysely, Vitest, shadcn/ui.

**Spec:** `docs/superpowers/specs/2026-12-08-plain-language-bills-design.md`

## Global Constraints

- `AiPreference = 'generate' | 'view' | 'off'`; default `view`; signed-out viewers behave as `view`.
- Generation only on explicit click by a `generate` user, checked server-side from the DB.
- Never render an older version's AI text as the current one.
- `ai_opt_in` column is kept (deprecated, no longer read) so a running old build keeps working during deploy; not dropped in `000043`.
- Do not run migrations or codegen; hand-edit `src/db/types.ts` to match `000043` and tell the user to run `pnpm migrate:up l` + `pnpm codegen`.

## Review Focus

- Description with abbreviations ("U.S.", "No. 5", "Haw. Rev. Stat.") must not split mid-sentence → headline tests.
- Description that is one sentence: the "What this bill does" body equals the headline; fine, but the card must not render an empty second line.
- Model output without the `Headline:` line (old prompt, model drift) → summary kept, headline null.
- Latest version has no summary but an older one does → card/dialog fall back to the description.
- `off` viewer receiving bills/details/compare through either transport arm → no AI fields in the payload.

---

### Task 1: Consent preference (`generate | view | off`)

**Files:** Create `src/lib/ai/ai-preference.ts`, `src/db/migrations/000043_plain_language_bills.{up,down}.sql`, test `src/lib/__tests__/ai-preference.test.ts`. Modify `src/types/preferences.ts`, `src/lib/core/preferences.ts`, `src/db/queries/user-preferences.ts`, `src/db/types.ts`, `src/app/actions/summaries.ts`, `src/lib/__tests__/preferences.test.ts`.

**Produces:** `type AiPreference`, `AI_PREFERENCES`, `isAiPreference(v): v is AiPreference`, `canViewAiSummaries(pref: AiPreference | null | undefined): boolean` (true unless `'off'`), `canGenerateAiSummaries(pref): boolean` (only `'generate'`). `getViewerAiPreference(userId: string | null): Promise<AiPreference | null>` in `db/queries/user-preferences.ts`.

- [ ] Tests: `canViewAiSummaries` true for generate/view/null, false for off; `canGenerateAiSummaries` only generate; `isAiPreference('on')` false; `DEFAULT_PREFERENCES.ai_preference === 'view'`.
- [ ] Migration: `user_preferences.ai_preference text NOT NULL DEFAULT 'view' CHECK (in generate/view/off)`, backfill `generate` where `ai_opt_in`; `bill_versions.ai_headline text`; table `version_diff_summaries`.
- [ ] Wire types, defaults, query whitelist (reject unknown values), `requireAiGenerate`.

### Task 2: Headline helpers

**Files:** Create `src/lib/bills/bill-headline.ts`, test `src/lib/__tests__/bill-headline.test.ts`.

**Produces:** `splitDescription(d): { headline: string | null; rest: string | null }`, `formatTopicLabel(title): string | null`, `pickLatestVersion<T extends {label: string}>(versions: T[]): T | null`, `getCardHeadline(bill: { nickname?, ai_headline?, description?, bill_title? }): { text: string | null; source: 'nickname' | 'ai' | 'description' | 'title' }`, `parseVersionSummaryOutput(raw): { headline: string | null; summary: string }`.

- [ ] Tests for each, incl. Review Focus abbreviation and missing-headline cases.

### Task 3: Prompt v2 + persisted headline

Modify `summary-prompts.ts` (§8 output: first line `Headline: …`, ≤ 12 words, verb-led consequence; bump `SUMMARY_PROMPT_VERSION` to `v2`), `summaries.ts` queries (`saveSummary(..., headline?)`), `summaries.ts` action (parse output for versions; return `headline` in `SummaryResult`).

### Task 4: Diff summary cache

`db/queries/summaries.ts`: `getCachedDiffSummary(older, newer)`, `saveDiffSummary(...)`. `summarizeDiffAction` returns the cache before inference and persists after. Compare arms attach `cachedAiSummary` (only when viewer may view).

### Task 5: Server read gating + card data

- `Bill.ai_headline?: string | null` from `getAdditionalBillData` (batch: versions' label + headline; latest via `pickLatestVersion`).
- `stripAiFromBills`, `stripAiFromBillDetails` (pure, in `bill-headline.ts` or `ai-preference.ts`) applied in getBills / getBillDetails action + route when viewer is `off`.

### Task 6: UI

- Kanban card: topic label next to bill number, `getCardHeadline`, AI icon w/ tooltip when source is `ai`, no description paragraph; memo comparator includes `ai_headline`.
- `BillDescription`: latest-version AI summary or full description; "Official description" disclosure; CTAs per spec §5; `generate` users get "Summarize in plain language".
- `SummarySection` + `VersionDiffAccordion`: three-state rules.
- Settings: three-stop `ToggleGroup`-style radio control; `openSettings` event so the bill dialog can open it.

### Task 7: Docs + verification

Update `docs/db/schema.md`, `ARCHITECTURE.md`, `role-views.md`. Run `pnpm typecheck`, `pnpm test`, `pnpm build`.
