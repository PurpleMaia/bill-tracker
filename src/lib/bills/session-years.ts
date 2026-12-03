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
 * True for a bill from a session before the live one (an archived past
 * session). Unknown and future years are not flagged.
 */
export function isPastSessionYear(year: number | null | undefined): boolean {
  return typeof year === 'number' && year < Math.min(...LIVE_SESSION_YEARS);
}
