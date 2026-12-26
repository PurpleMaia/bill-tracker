import { describe, it, expect } from 'vitest';
import { cleanViews, hasNewUpdate, viewsToStart } from '@/lib/bills/bill-views';
import { isUuid } from '@/lib/bills/search-params';

const A = '11111111-1111-1111-1111-111111111111';

describe('hasNewUpdate', () => {
  it('is true only when there is more than was seen', () => {
    expect(hasNewUpdate(4, 3)).toBe(true);
    expect(hasNewUpdate(3, 3)).toBe(false);
  });
  it('never marks a bill that was not seen before, or whose updates are unknown', () => {
    expect(hasNewUpdate(4, undefined)).toBe(false);
    expect(hasNewUpdate(undefined, 3)).toBe(false);
  });
});

describe('viewsToStart', () => {
  it('starts bills not seen before and those that lost updates', () => {
    const bills = [{ id: 'new', update_count: 2 }, { id: 'moved', update_count: 5 }, { id: 'fewer', update_count: 1 }];
    expect(viewsToStart(bills, { moved: 4, fewer: 3 })).toEqual([
      { billId: 'new', updates: 2 },
      { billId: 'fewer', updates: 1 },
    ]);
  });
  it('skips a bill whose updates are missing or empty', () => {
    expect(viewsToStart([{ id: 'a', update_count: 0 }, { id: 'b' }], { a: 3 })).toEqual([]);
  });
});

describe('cleanViews', () => {
  it('keeps real ids with whole counts, once per bill', () => {
    expect(
      cleanViews([{ billId: A, updates: 1 }, { billId: A, updates: 2 }, { billId: 'x', updates: 1 }, { billId: A, updates: 1.5 }, null], isUuid),
    ).toEqual([{ billId: A, updates: 2 }]);
    expect(cleanViews('nope', isUuid)).toEqual([]);
  });
});
