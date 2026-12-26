// PURE order of the cards in a board column: what needs doing soonest is on top.
import type { BillStatus } from '@/db/types';
import type { BillCompanion } from '@/types/legislation';
import { hasLiveCompanion } from '@/lib/bills/companions';
import { getNextDeadline } from '@/lib/bills/dead-bill';
import { todayHawaii } from '@/lib/core/utils';
import { getTestimonyDeadline } from '@/lib/testimony/hearing-schedule';
import { deadlinesForYear } from '@/lib/testimony/session-deadlines';
import { hasCommitteeRecommendation } from '@/lib/testimony/testimony-eligibility';

export interface OrderableBill {
  bill_number: string;
  year?: number | null;
  dead: boolean;
  companion?: BillCompanion | null;
  current_bill_status: string;
  committee_assignment?: string | null;
  latest_update?: { statustext: string; date: string } | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * When something is next due on a bill: testimony, 24 hours before a hearing
 * that is still to come, or else the next session deadline it has yet to meet.
 * Null when nothing is due (failed, on the Governor's desk, law).
 */
export function nextDueAt(bill: OrderableBill, now: Date): number | null {
  if (bill.dead) return null;
  const status = bill.current_bill_status as BillStatus;
  const text = bill.latest_update?.statustext ?? null;
  const { hearingAt, hearingPassed } = getTestimonyDeadline({ billStatus: status, latestStatusText: text, now });
  if (hearingAt && !hearingPassed && !(text && hasCommitteeRecommendation(text))) {
    return hearingAt.getTime() - DAY_MS;
  }
  if (!bill.committee_assignment) return null;
  const next = getNextDeadline(
    bill.bill_number,
    status,
    bill.committee_assignment,
    deadlinesForYear(bill.year),
    todayHawaii(now),
  );
  // Session deadlines run to the end of the day in Hawaii.
  return next ? new Date(`${next.date}T23:59:59-10:00`).getTime() : null;
}

/**
 * Nearest deadline first, then bills with nothing due, then stopped ones: those
 * whose companion is still moving above those that failed. Ties go to the
 * latest news.
 */
export function orderByDeadline<T extends OrderableBill>(bills: readonly T[], now: Date): T[] {
  return bills
    .map((bill) => ({
      bill,
      stopped: !bill.dead ? 0 : hasLiveCompanion(bill) ? 1 : 2,
      due: nextDueAt(bill, now) ?? Infinity,
      news: (bill.latest_update && Date.parse(bill.latest_update.date)) || 0,
    }))
    .sort((a, b) =>
      a.stopped - b.stopped ||
      (a.due === b.due ? 0 : a.due - b.due) ||
      b.news - a.news,
    )
    .map(({ bill }) => bill);
}
