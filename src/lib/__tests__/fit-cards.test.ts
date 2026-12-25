import { describe, expect, it } from 'vitest';
import { columnHeight, fitColumn, fitRow, nextPage, pageStart } from '@/lib/recommendations/fit-cards';

describe('fitColumn', () => {
  it('shows four full cards at the natural height', () => {
    expect(fitColumn(columnHeight(30), 30)).toEqual({ count: 4, short: false });
  });
  it('shortens four cards before dropping one', () => {
    expect(fitColumn(400, 30)).toEqual({ count: 4, short: true });
    expect(fitColumn(352, 30)).toEqual({ count: 4, short: true });
    expect(fitColumn(351, 30)).toEqual({ count: 3, short: false });
  });
  it('never shows more than there are, or none', () => {
    expect(fitColumn(columnHeight(2), 2)).toEqual({ count: 2, short: false });
    expect(fitColumn(10, 30).count).toBe(1);
  });
});

describe('fitRow', () => {
  it('fits cards by width, four at most', () => {
    expect([100, 484, 740, 2000].map(fitRow)).toEqual([1, 2, 3, 4]);
  });
});

describe('paging', () => {
  it('visits every bill, ends on a full page and starts over', () => {
    const seen = new Set<number>();
    let offset = 0;
    do {
      const start = pageStart(offset, 4, 30);
      for (let i = start; i < start + 4; i++) seen.add(i);
      offset = nextPage(offset, 4, 30);
    } while (offset !== 0);
    expect(seen.size).toBe(30);
    expect(pageStart(28, 4, 30)).toBe(26);
  });
  it('stays at the start when everything fits', () => {
    expect(nextPage(0, 4, 3)).toBe(0);
    expect(pageStart(8, 4, 3)).toBe(0);
  });
});
