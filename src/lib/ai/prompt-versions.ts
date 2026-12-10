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
export const SUMMARY_PROMPT_VERSION = 'v4';

/**
 * Whether a stored bill-version summary came from an older prompt. Such a
 * summary is still served from the cache; a "Generate & view" user may choose
 * to refresh it (summarizeDocumentAction's `refresh`), which is the only way
 * a cached summary is ever regenerated.
 */
export function isVersionSummaryOutdated(promptVersion: string | null | undefined): boolean {
  return promptVersion !== SUMMARY_PROMPT_VERSION;
}
