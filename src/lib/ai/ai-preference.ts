/**
 * A user's AI setting — the three-position slider in Settings.
 *
 *   generate — may trigger AI summaries, and sees everyone's
 *   view     — never triggers AI, but sees summaries others generated (default)
 *   off      — never triggers AI and sees no AI text at all
 *
 * Signed-out viewers have no preference and are treated as `view`.
 *
 * Summaries are generated once and shared: what one `generate` user creates is
 * shown to every `generate` and `view` viewer. Pure module — the server reads
 * the stored preference (db/queries/user-preferences) and decides with these.
 */
export const AI_PREFERENCES = ['generate', 'view', 'off'] as const;

export type AiPreference = (typeof AI_PREFERENCES)[number];

export const DEFAULT_AI_PREFERENCE: AiPreference = 'view';

export function isAiPreference(value: unknown): value is AiPreference {
  return typeof value === 'string' && (AI_PREFERENCES as readonly string[]).includes(value);
}

/** Whether this viewer may see AI summaries someone already generated. */
export function canViewAiSummaries(pref: AiPreference | null | undefined): boolean {
  return pref !== 'off';
}

/** Whether this viewer may trigger a new AI summary. */
export function canGenerateAiSummaries(pref: AiPreference | null | undefined): boolean {
  return pref === 'generate';
}

/**
 * Server read paths call these for a viewer on `off`, so AI text is left out
 * of the payload rather than merely hidden in the UI. Neither mutates its input.
 */
export function withoutAiHeadlines<T extends { ai_headline?: string | null }>(bills: T[]): T[] {
  return bills.map((b) => ({ ...b, ai_headline: null }));
}

export function withoutAiText<
  T extends {
    ai_headline?: string | null;
    versions: Array<{ aiSummary: string | null; aiHeadline: string | null }>;
    reports: Array<{ aiSummary: string | null }>;
  },
>(details: T): T {
  return {
    ...details,
    ai_headline: null,
    versions: details.versions.map((v) => ({ ...v, aiSummary: null, aiHeadline: null })),
    reports: details.reports.map((r) => ({ ...r, aiSummary: null })),
  };
}
