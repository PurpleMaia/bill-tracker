// PURE order of the spreadsheet's rows.
import { nextDueAt, orderByDeadline, type OrderableBill } from '@/lib/bills/board-order';
import { COLUMN_INDEX } from '@/lib/bills/kanban-columns';

export type TableSortKey = 'next' | 'number' | 'stage' | 'update' | 'committee';
export type SortDirection = 'asc' | 'desc';

/** The direction a column starts in: the newest news first, everything else from the top. */
export const FIRST_DIRECTION: Record<TableSortKey, SortDirection> = {
  next: 'asc', number: 'asc', stage: 'asc', update: 'desc', committee: 'asc',
};

/** "SB 2210 SD1" → ["SB", 2210]: the draft is not part of the number. */
function numberParts(billNumber: string): [string, number] {
  const m = /^\s*([A-Za-z]+)\s*0*(\d+)/.exec(billNumber);
  return m ? [m[1].toUpperCase(), Number(m[2])] : [billNumber, 0];
}

function byNumber(a: OrderableBill, b: OrderableBill): number {
  const [typeA, numA] = numberParts(a.bill_number);
  const [typeB, numB] = numberParts(b.bill_number);
  return typeA.localeCompare(typeB) || numA - numB || (b.year ?? 0) - (a.year ?? 0);
}

/** What a column sorts by. Null means nothing to sort by: those rows go last either way. */
function sortValue(bill: OrderableBill, key: Exclude<TableSortKey, 'number'>, now: Date): number | string | null {
  switch (key) {
    case 'next': return nextDueAt(bill, now);
    case 'stage': return COLUMN_INDEX[bill.current_bill_status] ?? null;
    case 'update': return (bill.latest_update && Date.parse(bill.latest_update.date)) || null;
    case 'committee': return bill.committee_assignment?.trim() || null;
  }
}

/** The bills in one column's order. Ties fall back to the nearest deadline first. */
export function orderTable<T extends OrderableBill>(
  bills: readonly T[],
  key: TableSortKey,
  direction: SortDirection,
  now: Date,
): T[] {
  const sign = direction === 'asc' ? 1 : -1;
  if (key === 'number') return [...bills].sort((a, b) => sign * byNumber(a, b));
  const base = orderByDeadline(bills, now);
  if (key === 'next' && direction === 'asc') return base;
  return base
    .map((bill) => ({ bill, value: sortValue(bill, key, now) }))
    .sort((a, b) => {
      if (a.value === null || b.value === null) return (a.value === null ? 1 : 0) - (b.value === null ? 1 : 0);
      return sign * (typeof a.value === 'number' && typeof b.value === 'number'
        ? a.value - b.value
        : String(a.value).localeCompare(String(b.value)));
    })
    .map(({ bill }) => bill);
}
