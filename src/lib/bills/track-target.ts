// PURE: the few facts about a bill that tracking it, and logging in to track it,
// have to say: what it is, where it stands and when it is heard.
import { billNextStep } from '@/lib/bills/next-step';
import { spacedNumber } from '@/lib/bills/bill-status-line';
import { HAWAII_TIME_ZONE } from '@/lib/testimony/hearing-schedule';
import type { Bill, BillSearchResult } from '@/types/legislation';

/** Only `id` and `bill_number` are always known; without the rest, less is said. */
export type TrackTarget = Pick<Bill, 'id' | 'bill_number'> &
  Partial<Pick<Bill, 'bill_title' | 'nickname' | 'year' | 'dead' | 'current_bill_status' | 'committee_assignment'>> & {
    latest_update?: { statustext: string; date: string } | null;
  };

export function trackTarget(bill: Bill | BillSearchResult): TrackTarget {
  const status = 'bill_status' in bill ? bill.bill_status : bill.current_bill_status;
  return {
    id: bill.id,
    bill_number: bill.bill_number,
    bill_title: bill.bill_title,
    nickname: bill.nickname,
    year: bill.year,
    dead: bill.dead,
    current_bill_status: status ?? undefined,
    committee_assignment: bill.committee_assignment,
    latest_update: bill.latest_update && { statustext: bill.latest_update.statustext, date: String(bill.latest_update.date) },
  };
}

export interface TrackedMessage {
  title: string;
  /** "Thu, Feb 11 at 8:45 AM", while the hearing is still to come. */
  hearing: string | null;
  /** What to do about it. */
  next: string | null;
  /** Offer to write testimony, and whether it is due within two days. */
  write: 'soon' | 'later' | null;
}

/** What to say once a bill is tracked: that it worked, and what comes next. */
export function trackedMessage(
  bill: TrackTarget,
  { orgName, isNew, testimonyState, teamTestified, now }: {
    orgName: string | null;
    /** False when it was tracked already. */
    isNew: boolean;
    testimonyState?: 'draft' | 'submitted';
    teamTestified: boolean;
    now: Date;
  },
): TrackedMessage {
  const title = `${spacedNumber(bill.bill_number)} ${isNew ? 'is' : 'was already'} on ${orgName ? `${orgName}’s` : 'your'} board`;
  if (!bill.current_bill_status || bill.dead) return { title, hearing: null, next: null, write: null };

  const step = billNextStep(
    {
      id: bill.id,
      bill_number: bill.bill_number,
      year: bill.year ?? null,
      dead: false,
      current_bill_status: bill.current_bill_status,
      committee_assignment: bill.committee_assignment ?? null,
      latest_update: (bill.latest_update ?? null) as Bill['latest_update'],
    },
    { act: true, testimonyState, teamTestified, contacts: null, now },
  );
  if (step.testimonyOpen && step.hearingAt) {
    const day = step.hearingAt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: HAWAII_TIME_ZONE });
    const time = step.hearingAt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: HAWAII_TIME_ZONE });
    const due = new Date(step.hearingAt.getTime() - 24 * 60 * 60 * 1000);
    const dueDay = due.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: HAWAII_TIME_ZONE });
    return {
      title,
      hearing: `${day} at ${time}`,
      next: !step.testimony || step.teamDone ? null : due <= now ? 'Testimony is late, so send it now.' : `Send testimony by ${dueDay}.`,
      write: !step.testimony || step.teamDone ? null : step.soon ? 'soon' : 'later',
    };
  }
  if (step.needsHearingBy && step.nextDeadline) {
    const by = new Date(`${step.nextDeadline.date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return { title, hearing: null, next: `It needs a hearing by ${by}.`, write: null };
  }
  return { title, hearing: null, next: null, write: null };
}
