import { SCHEDULED_STATUSES } from '@/lib/testimony/testimony-eligibility';
import { getTestimonyDeadline } from '@/lib/testimony/hearing-schedule';
import { testimonyClosedReason } from '@/lib/testimony/testimony-round';
import { deadlinesForYear } from '@/lib/testimony/session-deadlines';
import type { BillStatus } from '@/db/types';
import type { ProspectBill } from '@/lib/testimony/testimony-prospects';

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const TESTIMONY_WINDOW_MS = 24 * HOUR_MS;
const SCHEDULED = new Set<string>(SCHEDULED_STATUSES);

// "The committee(s) on FIN has scheduled a public hearing on ..." /
// "Bill scheduled to be heard by HSG on Friday, ..." — joint referrals as "AGR/EDN" or "AGR, EDN".
const COMMITTEE_PATTERNS = [
  /committee\(s\)\s+on\s+([A-Z0-9][A-Z0-9\-\/, ]*?)\s+(?:has|have)\s+scheduled/i,
  /heard\s+by\s+([A-Z0-9][A-Z0-9\-\/, ]*?)\s+on\b/i,
];

/** The committee code(s) a hearing notice names ("FIN", "AGR/EDN"), or null. */
export function parseHearingCommittee(statusText: string | null | undefined): string | null {
  if (!statusText) return null;
  for (const pattern of COMMITTEE_PATTERNS) {
    const match = statusText.match(pattern);
    if (match) {
      const codes = match[1].split(/[\/,\s]+/).filter(Boolean);
      if (codes.length > 0) return codes.join('/').toUpperCase();
    }
  }
  return null;
}

/**
 * Time left to submit testimony (due 24 hours before the hearing): "Closes in
 * 1d 4h", "Closes in 3h 20m", or "Due now" inside the last 24 hours (the
 * hearing hasn't started, so late testimony may still be accepted).
 */
export function closesInLabel(hearingAt: Date, now: Date): string {
  const ms = hearingAt.getTime() - TESTIMONY_WINDOW_MS - now.getTime();
  if (ms <= 0) return 'Due now';
  const days = Math.floor(ms / (24 * HOUR_MS));
  const hours = Math.floor((ms % (24 * HOUR_MS)) / HOUR_MS);
  if (days > 0) return `Closes in ${days}d ${hours}h`;
  const minutes = Math.floor((ms % HOUR_MS) / MINUTE_MS);
  return hours > 0 ? `Closes in ${hours}h ${minutes}m` : `Closes in ${minutes}m`;
}

/** The testimony fields the hearing list reads (a `TestimonyListItem` fits). */
export interface HighlightTestimony {
  id: string;
  billId: string;
  isCurrentRound: boolean;
  submittedAt: string | null;
  /** Both null for a testimony written before hearing rounds existed. */
  chamber: string | null;
  committee: string | null;
}

/**
 * The user's testimony for the bill's current round, by the coversRound rule:
 * a round-tagged match; a pre-round testimony counts only while the bill has
 * no round-tagged ones.
 */
function currentRoundTestimony(testimonies: readonly HighlightTestimony[], billId: string): HighlightTestimony | null {
  const forBill = testimonies.filter((t) => t.billId === billId);
  const tagged = forBill.filter((t) => t.chamber !== null || t.committee !== null);
  return (tagged.length > 0 ? tagged.find((t) => t.isCurrentRound) : forBill[0]) ?? null;
}

export interface HearingHighlight {
  billId: string;
  billNumber: string;
  billLabel: string;
  hearingAt: Date;
  /** Committee code(s) from the notice, else the bill's current committee; null if unknown. */
  committee: string | null;
  /** Deadline (hearing minus 24h) is now or within 48 hours. */
  urgent: boolean;
  /** The user's testimony for this hearing's round, if started. */
  testimony: { id: string; submitted: boolean } | null;
}

/**
 * Bills on the user's board with a committee hearing coming up that the public
 * can still testify at, soonest first. A bill without a readable hearing time,
 * or whose hearing has started, is left out (To write still lists it).
 */
export function buildHearingHighlights(
  bills: readonly (ProspectBill & { current_committee?: string[] | null; committee_step?: string[] | null })[],
  testimonies: readonly HighlightTestimony[],
  now: Date,
): HearingHighlight[] {
  const seen = new Set<string>();
  const highlights: HearingHighlight[] = [];

  for (const bill of bills) {
    if (seen.has(bill.id) || bill.archived || bill.dead || !SCHEDULED.has(bill.current_bill_status)) continue;
    seen.add(bill.id);
    const latestStatusText = bill.latest_update?.statustext ?? null;
    const deadline = getTestimonyDeadline({
      billStatus: bill.current_bill_status as BillStatus,
      latestStatusText,
      now,
    });
    if (!deadline.hearingAt || deadline.hearingPassed) continue;
    const closed = testimonyClosedReason({
      dead: bill.dead,
      billStatus: bill.current_bill_status,
      committeeAssignment: bill.committee_assignment ?? null,
      latestStatusText,
      deadlines: deadlinesForYear(bill.year ?? null),
      year: bill.year ?? null,
      now,
    });
    if (closed !== null) continue;

    const mine = currentRoundTestimony(testimonies, bill.id);
    highlights.push({
      billId: bill.id,
      billNumber: bill.bill_number,
      billLabel: bill.nickname || bill.bill_title || '',
      hearingAt: deadline.hearingAt,
      committee:
        parseHearingCommittee(latestStatusText) ??
        (bill.committee_step?.length
          ? bill.committee_step.join('/')
          : bill.current_committee?.length
            ? bill.current_committee.join('/')
            : null),
      urgent: deadline.urgent,
      testimony: mine ? { id: mine.id, submitted: mine.submittedAt !== null } : null,
    });
  }

  return highlights.sort((a, b) => a.hearingAt.getTime() - b.hearingAt.getTime());
}
