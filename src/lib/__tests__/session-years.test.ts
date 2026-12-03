import { describe, it, expect } from 'vitest';
import { isPastSessionYear, RECOMMENDATION_YEARS, SESSION_YEARS } from '@/lib/bills/session-years';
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

  it('search intro follows the live session; recommendations add past sessions', () => {
    expect(SESSION_YEARS).toEqual(LIVE_SESSION_YEARS);
    expect(RECOMMENDATION_YEARS).toEqual([...LIVE_SESSION_YEARS, ...PAST_SESSION_YEARS]);
  });
});
