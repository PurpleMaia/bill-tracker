import { describe, it, expect } from 'vitest';
import { isPastSessionYear, isSessionOver, sessionOverTitle, RECOMMENDATION_YEARS, SESSION_YEARS } from '@/lib/bills/session-years';
import { LIVE_SESSION_YEARS, PAST_SESSION_YEARS } from '@/lib/bills/search-params';

describe('session years', () => {
  it('flags archived past sessions only', () => {
    expect(isPastSessionYear(2025)).toBe(true);
    expect(isPastSessionYear(2026)).toBe(true);
    expect(isPastSessionYear(2027)).toBe(false);
    expect(isPastSessionYear(2028)).toBe(false);
    expect(isPastSessionYear(null)).toBe(false);
    expect(isPastSessionYear(undefined)).toBe(false);
  });

  it('is over for a past year or an archived bill, never for an unknown year alone', () => {
    expect(isSessionOver({ year: 2026 })).toBe(true);
    expect(isSessionOver({ year: null, archived: true })).toBe(true);
    expect(isSessionOver({ year: 2027, archived: false })).toBe(false);
    expect(isSessionOver({ year: null })).toBe(false);
    expect(sessionOverTitle(2026)).toBe('The 2026 session is over');
    expect(sessionOverTitle(null)).toBe('That session is over');
  });

  it('search intro follows the live session; recommendations add past sessions', () => {
    expect(SESSION_YEARS).toEqual(LIVE_SESSION_YEARS);
    expect(RECOMMENDATION_YEARS).toEqual([...LIVE_SESSION_YEARS, ...PAST_SESSION_YEARS]);
  });
});
