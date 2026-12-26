import { describe, expect, it } from 'vitest';
import type { OrderableBill } from '@/lib/bills/board-order';
import { orderTable, type SortDirection, type TableSortKey } from '@/lib/bills/table-order';

const NOW = new Date('2026-02-10T19:00:00Z');
const bill = (bill_number: string, over: Partial<OrderableBill> = {}): OrderableBill => ({
  bill_number, year: 2026, dead: false, current_bill_status: 'introduced', committee_assignment: 'HHS, WAM',
  latest_update: { date: '2026-02-01', statustext: 'Referred to HHS, WAM.' }, ...over,
});
const order = (key: TableSortKey, direction: SortDirection, ...bills: OrderableBill[]) =>
  orderTable(bills, key, direction, NOW).map((b) => b.bill_number);

describe('orderTable', () => {
  it('sorts numbers by value within House then Senate, ignoring the draft', () => {
    const bills = [bill('SB1000'), bill('SB99 SD1'), bill('HB1427')];
    expect(order('number', 'asc', ...bills)).toEqual(['HB1427', 'SB99 SD1', 'SB1000']);
    expect(order('number', 'desc', ...bills)).toEqual(['SB1000', 'SB99 SD1', 'HB1427']);
  });
  it('sorts stages by the path to law, not the alphabet', () => {
    expect(order('stage', 'asc',
      bill('LAW1', { current_bill_status: 'governorSigns' }),
      bill('CROSS1', { current_bill_status: 'crossoverWaiting1' }),
      bill('FIRST1'),
    )).toEqual(['FIRST1', 'CROSS1', 'LAW1']);
  });
  it('keeps rows with nothing to sort by last in both directions', () => {
    const bills = [bill('SB1', { latest_update: null }), bill('SB2'), bill('SB3', { latest_update: { date: '2026-02-09', statustext: 'x' } })];
    expect(order('update', 'desc', ...bills)).toEqual(['SB3', 'SB2', 'SB1']);
    expect(order('update', 'asc', ...bills)).toEqual(['SB2', 'SB3', 'SB1']);
    const next = [bill('DEAD1', { dead: true }), bill('SB2')];
    expect(order('next', 'asc', ...next)).toEqual(['SB2', 'DEAD1']);
    expect(order('next', 'desc', ...next)).toEqual(['SB2', 'DEAD1']);
  });
});
