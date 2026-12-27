// PURE: what each row of the testimony page says about its deadline, and in
// what order rows come. The page itself only lays them out.
import type { BillStatus } from '@/db/types';
import { getNextDeadline, type DeadlineEntry } from '@/lib/bills/dead-bill';
import { todayHawaii } from '@/lib/core/utils';
import { getTestimonyDeadline } from '@/lib/testimony/hearing-schedule';
import { deadlinesForYear } from '@/lib/testimony/session-deadlines';
import { getDraftEligibility, isTestimonyUrgent } from '@/lib/testimony/testimony-eligibility';
import type { TestimonyListItem, TestimonyProspect } from '@/types/testimony';

export interface HearingTiming {
  /** The hearing it is for, when one is set and its time can be read. */
  hearingAt: Date | null;
  /** 'late, send it now' / 'due in 36h' / 'due in 3d'; null when nothing counts down. */
  countdown: string | null;
  /** Due within 48 hours, or already late. */
  urgent: boolean;
}

export interface DraftRow extends HearingTiming {
  item: TestimonyListItem;
  /** It can no longer be submitted. */
  closed: boolean;
  /** Why, unless the bill failed (the row already says so). */
  closedNote: string | null;
}

export interface ProspectRow extends HearingTiming {
  item: TestimonyProspect;
  /** With no hearing yet: the session deadline the bill has to meet next. */
  nextDeadline: DeadlineEntry | null;
}

const NO_HEARING = { hearingAt: null, countdown: null, urgent: false, hearingPassed: false };

/**
 * Only a hearing the bill is scheduled for now counts. A bill waiting on its
 * next committee still carries the last committee's notice in its latest line.
 */
function currentHearing(status: string, latestStatusText: string | null, now: Date) {
  return isTestimonyUrgent(status as BillStatus)
    ? getTestimonyDeadline({ billStatus: status as BillStatus, latestStatusText, now })
    : NO_HEARING;
}

export function draftRow(item: TestimonyListItem, now: Date): DraftRow {
  const closed = (note: string | null): DraftRow => ({
    item, hearingAt: null, countdown: null, urgent: false, closed: true, closedNote: item.dead ? null : note,
  });
  if (!item.isCurrentRound) return closed(`That hearing has passed. The bill is now at ${item.currentRoundLabel}.`);
  // The rule for drafts, not for the public: one for the next committee isn't
  // closed just because that committee hasn't set its hearing.
  const eligibility = getDraftEligibility({
    dead: item.dead,
    billStatus: item.billStatus as BillStatus,
    committeeAssignment: item.committeeAssignment,
    deadlines: deadlinesForYear(item.year),
    today: todayHawaii(now),
    latestStatusText: item.latestStatusText,
    billYear: item.year,
  });
  if (!eligibility.allowed) return closed(eligibility.reason);
  const { hearingAt, countdown, urgent, hearingPassed } = currentHearing(item.billStatus, item.latestStatusText, now);
  if (hearingPassed) return closed('The hearing has been held, so testimony is closed.');
  return { item, hearingAt, countdown, urgent, closed: false, closedNote: null };
}

/** Null once the bill's hearing has been held: there is nothing left to write for. */
export function prospectRow(item: TestimonyProspect, now: Date): ProspectRow | null {
  const { hearingAt, countdown, urgent, hearingPassed } = currentHearing(item.billStatus, item.latestStatusText, now);
  if (hearingPassed) return null;
  const nextDeadline = !item.scheduled && item.committeeAssignment
    ? getNextDeadline(item.billNumber, item.billStatus as BillStatus, item.committeeAssignment, deadlinesForYear(item.year), todayHawaii(now))
    : null;
  return { item, hearingAt, countdown, urgent, nextDeadline };
}

type ToWrite = Pick<HearingTiming, 'hearingAt'> & { item: { billNumber: string } };

/** Soonest hearing first; a hearing with no time posted goes last. */
export function byHearing(a: ToWrite, b: ToWrite): number {
  const at = (row: ToWrite) => row.hearingAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
  return at(a) - at(b) || a.item.billNumber.localeCompare(b.item.billNumber, undefined, { numeric: true });
}

/** The deadline a waiting bill has to meet soonest first, then by number. */
export function byNextDeadline(a: ProspectRow, b: ProspectRow): number {
  return (a.nextDeadline?.date ?? '9').localeCompare(b.nextDeadline?.date ?? '9')
    || a.item.billNumber.localeCompare(b.item.billNumber, undefined, { numeric: true });
}

/** Drafts that can still be sent first, the soonest hearing leading, then the last edited. */
export function byDraftUrgency(a: DraftRow, b: DraftRow): number {
  if (a.closed !== b.closed) return a.closed ? 1 : -1;
  const at = (row: DraftRow) => row.hearingAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
  return at(a) - at(b) || (b.item.updatedAt ?? '').localeCompare(a.item.updatedAt ?? '');
}
