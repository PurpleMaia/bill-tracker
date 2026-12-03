import { LIVE_SESSION_YEARS, PAST_SESSION_YEARS } from '@/lib/bills/search-params';

/**
 * Legislative session years considered "current" for the search intro.
 * Follows LIVE_SESSION_YEARS so a session rollover updates it too.
 */
export const SESSION_YEARS: number[] = LIVE_SESSION_YEARS;

/**
 * Years recommendations draw from: the live session plus archived past sessions.
 * Newer years rank first (see rankRecommendations).
 */
export const RECOMMENDATION_YEARS: number[] = [...LIVE_SESSION_YEARS, ...PAST_SESSION_YEARS];

/**
 * True for a bill from a session that is no longer live (an archived past
 * session). Unknown years are not flagged.
 */
export function isPastSessionYear(year: number | null | undefined): boolean {
  return typeof year === 'number' && !LIVE_SESSION_YEARS.includes(year);
}
