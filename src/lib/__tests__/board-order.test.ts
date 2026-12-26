import { describe, expect, it } from 'vitest';
import { nextDueAt, orderByDeadline, type OrderableBill } from '@/lib/bills/board-order';

// 2026: a session with a real deadline calendar.
const NOW = new Date('2026-02-10T19:00:00Z');
const hearing = (day: string) => ({
  date: '2026-02-09',
  statustext: `The committee(s) on WAM has scheduled a public hearing on ${day} 10:00AM; Conference Room 211 & Videoconference.`,
});
const bill = (over: Partial<OrderableBill> & { bill_number: string }): OrderableBill => ({
  year: 2026,
  dead: false,
  current_bill_status: 'introduced',
  committee_assignment: 'HHS, WAM',
  latest_update: { date: '2026-02-01', statustext: 'Referred to HHS, WAM.' },
  ...over,
});
const order = (...bills: OrderableBill[]) => orderByDeadline(bills, NOW).map((b) => b.bill_number);

describe('nextDueAt', () => {
  it('is 24 hours before a hearing that is still to come', () => {
    const due = nextDueAt(bill({ bill_number: 'SB1', current_bill_status: 'scheduled1', latest_update: hearing('02-18-26') }), NOW);
    expect(due).toBe(Date.parse('2026-02-17T10:00:00-10:00'));
  });
  it('is nothing for a failed bill or a law', () => {
    expect(nextDueAt(bill({ bill_number: 'SB1', dead: true }), NOW)).toBeNull();
    expect(nextDueAt(bill({ bill_number: 'SB1', current_bill_status: 'governorSigns' }), NOW)).toBeNull();
  });
  it('is a session deadline for a bill waiting for a hearing', () => {
    expect(nextDueAt(bill({ bill_number: 'SB1' }), NOW)).toBeGreaterThan(NOW.getTime());
  });
});

describe('orderByDeadline', () => {
  it('puts the nearest hearing first, whatever the latest news', () => {
    const late = bill({ bill_number: 'SB1', current_bill_status: 'scheduled1', latest_update: { ...hearing('02-18-26'), date: '2026-02-10' } });
    const soon = bill({ bill_number: 'SB2', current_bill_status: 'scheduled1', latest_update: { ...hearing('02-12-26'), date: '2026-02-05' } });
    expect(order(late, soon)).toEqual(['SB2', 'SB1']);
  });
  it('puts bills with nothing due after those, then stopped ones, failed last', () => {
    const companion = { id: 'c', bill_number: 'HB9', dead: false } as OrderableBill['companion'];
    expect(order(
      bill({ bill_number: 'FAILED1', dead: true, latest_update: { date: '2026-02-10', statustext: 'Deferred.' } }),
      bill({ bill_number: 'MOVING1', dead: true, companion }),
      bill({ bill_number: 'LAW1', current_bill_status: 'governorSigns', latest_update: { date: '2026-01-20', statustext: 'Act 1.' } }),
      bill({ bill_number: 'SB1' }),
    )).toEqual(['SB1', 'LAW1', 'MOVING1', 'FAILED1']);
  });
  it('breaks ties by the latest news and does not change its input', () => {
    const input = [bill({ bill_number: 'SB1' }), bill({ bill_number: 'SB2', latest_update: { date: '2026-02-08', statustext: 'Referred.' } })];
    expect(order(...input)).toEqual(['SB2', 'SB1']);
    expect(input[0].bill_number).toBe('SB1');
  });
});
