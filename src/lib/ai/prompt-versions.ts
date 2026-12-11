/**
 * Prompt versions safe to import from client code (no prompt text here, so the
 * prompts in summary-prompts.ts stay out of the browser bundle).
 */

/** Bump when the bill-version prompt changes. Provenance only — NOT a cache key. */
// v2: output starts with a "Headline:" line (see parseVersionSummaryOutput).
// v3: headline names the 1–3 most significant changes; **bold** key phrases;
//     trailing "Key terms:" list (see lib/ai/summary-display.ts).
// v4: "Key terms:" renamed "Things to know:"; favors legal jargon over
//     self-explanatory agency names; adds "Current law (HRS §…)" lines.
// v5: checklist (deadlines, power shifts, exemptions, immunity, repeals,
//     effective date/triggers); "previously… now…" from bracketed deletions;
//     official description passed in for checking only; reads the bill's
//     HTML so added wording arrives marked <ins>, deleted <del>.
// v6: labelled sections for the dialog's reading column — "What this bill
//     does:", "What changed from current law:" (Previously…; now… bullets),
//     optional "Description check:", glossary-only "Things to know:".
// v7: "Who this affects:" list — one cited line per directly affected group,
//     no judging words, no unattributed predictions.
export const SUMMARY_PROMPT_VERSION = 'v7';

/**
 * Whether a stored bill-version summary came from an older prompt. Such a
 * summary is still served from the cache; a "Generate & view" user may choose
 * to refresh it (summarizeDocumentAction's `refresh`), which is the only way
 * a cached summary is ever regenerated.
 */
export function isVersionSummaryOutdated(promptVersion: string | null | undefined): boolean {
  return promptVersion !== SUMMARY_PROMPT_VERSION;
}
