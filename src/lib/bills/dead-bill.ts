import { BillStatus } from '@/db/types';
import { COLUMN_INDEX } from '@/lib/bills/kanban-columns';

// --- Types ---

export type ReferralType = 'single' | 'double' | 'triple';
export type Chamber = 'HB' | 'SB';

export interface DeadlineEntry {
  name: string;
  date: string;
  minimumStatus: BillStatus;
}

export interface DeadBillResult {
  dead: boolean;
  reason: string;
  /** The specific deadline the bill failed, if death was due to a missed deadline */
  failedDeadline?: DeadlineEntry;
}

export interface SessionDeadlines {
  session: number;
  deadlines: {
    first_triple_referral_filing: { HB: string; SB: string };
    first_lateral_filing: string;
    first_lateral: string;
    single_referral_filing: { SB: string; HB: string };
    first_decking: string;
    first_crossover: string;
    second_triple_referral_filing: string;
    second_lateral_filing: string;
    second_lateral: string;
    second_decking: string;
    second_crossover: string;
    final_decking_non_fiscal: string;
    final_decking_fiscal: string;
    adjournment_sine_die: string;
  };
}

export interface StatusUpdate {
  statustext: string;
  date: string;
  chamber: string;
}

// --- Committee Parsing ---

export function parseCommittees(committeeAssignment: string): string[] {
  return committeeAssignment
    .split(',')
    .map((c) => c.trim())
    .filter((c) => c.length > 0);
}

export function getReferralType(committeeCount: number): ReferralType {
  if (committeeCount >= 3) return 'triple';
  if (committeeCount === 2) return 'double';
  return 'single';
}

export function getBillChamber(billNumber: string): Chamber {
  const prefix = billNumber.replace(/[0-9]/g, '').toUpperCase();
  if (prefix.startsWith('SB')) return 'SB';
  return 'HB';
}

/**
 * A bill is fiscal if its committee assignment includes FIN or WAM.
 * Joint committees like JDL/WAM also count.
 */
export function isFiscalBill(committeeAssignment: string): boolean {
  return committeeAssignment.toUpperCase().includes('FIN') ||
    committeeAssignment.toUpperCase().includes('WAM');
}

// --- Enacted (became-law) Detection ---

/**
 * Statuses where the bill has become law. These are terminal successes — the
 * opposite of "failed" — so a bill in one of them cannot be marked dead/failed.
 *   - governorSigns: the Governor signed the bill into law (it is now an Act).
 *   - lawWithoutSignature: the Governor let the deadline pass, so it became law
 *     without a signature.
 */
const ENACTED_STATUSES: ReadonlySet<string> = new Set([
  'governorSigns',
  'lawWithoutSignature',
]);

/** True when the bill has been enacted into law (signed, or law without signature). */
export function isEnacted(status: BillStatus | string | null | undefined): boolean {
  return !!status && ENACTED_STATUSES.has(status as string);
}

// --- Phase Detection ---

export function isPreCrossover(status: BillStatus): boolean {
  const statusStr = status as string;
  return !statusStr.startsWith('crossover') &&
    !['passedCommittees', 'conferenceAssigned', 'conferenceScheduled',
      'conferenceDeferred', 'conferencePassed', 'transmittedGovernor',
      'vetoList', 'governorSigns', 'lawWithoutSignature'].includes(statusStr);
}

// --- Kill Condition 1: Explicit Deferral ---

/**
 * A permanent deferral looks like:
 *   "The committee on JDC deferred the measure."
 *   "The committee(s) on LAB recommend(s) that the measure be deferred."
 *   "The recommendation was not adopted."
 *
 * A temporary deferral (NOT a kill) looks like: "...deferred the measure until 04-06-26..."
 *
 * Only permanent deferrals count as kills. A deferral is permanent if:
 * 1. The statustext contains a kill phrase (see below) WITHOUT "until" after it, AND
 * 2. There is no subsequent status update after the deferral (bill did not recover)
 */

function isDeferralText(text: string): boolean {
  return text.includes('deferred the measure') ||
    text.includes('measure be deferred') ||
    text.includes('recommendation was not adopted');
}

export function findPermanentDeferral(statusUpdates: StatusUpdate[]): StatusUpdate | null {
  // Sort by date properly (dates may be M/D/YYYY strings, not ISO)
  const sorted = [...statusUpdates].sort((a, b) =>
    new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  for (let i = 0; i < sorted.length; i++) {
    const text = sorted[i].statustext.toLowerCase();

    if (!isDeferralText(text)) continue;

    // Skip temporary deferrals ("deferred the measure until ...")
    if (text.includes('deferred the measure until')) continue;

    // Check if the bill recovered — any subsequent status update that is NOT a deferral means it did
    const hasSubsequentActivity = sorted.slice(i + 1).some((u) => {
      const uText = u.statustext.toLowerCase();
      return !isDeferralText(uText);
    });
    if (hasSubsequentActivity) continue;

    return sorted[i];
  }
  return null;
}

export function isExplicitlyDeferred(statusUpdates: StatusUpdate[]): boolean {
  return findPermanentDeferral(statusUpdates) !== null;
}

/**
 * Derives a short human-readable death reason from just the latest status update text.
 * Used on the kanban card where we don't have full algorithm context.
 */
export function getDeadReasonFromUpdate(latestStatusText: string | null): string {
  if (!latestStatusText) return 'Missed deadline';

  const text = latestStatusText.toLowerCase();

  // Check for explicit deferral language
  if (isDeferralText(text)) {
    if (text.includes('recommendation was not adopted')) {
      const committeeMatch = latestStatusText.match(/committee(?:\(s\))?\s+on\s+(\S+)/i);
      const committee = committeeMatch ? committeeMatch[1] : null;
      return committee ? `Recommendation not adopted by ${committee}` : 'Recommendation not adopted';
    }
    const committeeMatch = latestStatusText.match(/committee(?:\(s\))?\s+on\s+(\S+)/i);
    const committee = committeeMatch ? committeeMatch[1] : null;
    return committee ? `Deferred by ${committee}` : 'Deferred by committee';
  }

  return 'Missed deadline';
}

// --- Final Reading Votes ---

export type ChamberName = 'House' | 'Senate';

export interface FinalReadingVotes {
  passed: ChamberName[];
  failed: ChamberName[];
}

/**
 * Each chamber's latest Final Reading result on the CURRENT conference draft,
 * from status updates like
 *   "Passed Final Reading as amended in CD 1 ..."  /  "Conference committee report adopted. Passed Final Reading."
 *   "Failed to pass Final Reading. Ayes, 11; ... Noes, 12 ..."
 * "Received notice of passage on Final Reading in House" is the other chamber's
 * notice, not a vote, so it is ignored. A conference draft needs both chambers.
 *
 * Updates carry only a calendar date (no time or sequence), so they are handled
 * a day at a time:
 * - A new "Reported from Conference Committee" draft clears earlier votes — a
 *   House pass of CD 1 plus a Senate pass of CD 2 is not both chambers passing
 *   one draft. Final Reading needs 48 hours' notice after a report, so votes
 *   dated the same day as a report belong to the earlier draft: the day's votes
 *   are applied first, then the report clears them.
 * - Conflicting results in one chamber on one day (a same-day reconsideration)
 *   can't be ordered, so failure wins. This only explains bills already marked
 *   failed, and counting both chambers as passed would hide why it failed.
 */
export function getFinalReadingVotes(statusUpdates: StatusUpdate[]): FinalReadingVotes {
  const byDay = new Map<number, StatusUpdate[]>();
  for (const u of statusUpdates) {
    const day = new Date(u.date).getTime();
    const list = byDay.get(day);
    if (list) list.push(u);
    else byDay.set(day, [u]);
  }

  const latest = new Map<ChamberName, boolean>();
  for (const day of [...byDay.keys()].sort((a, b) => a - b)) {
    const dayResults = new Map<ChamberName, boolean>();
    let newDraftReported = false;
    for (const u of byDay.get(day)!) {
      const text = u.statustext.toLowerCase();
      if (text.includes('reported from conference committee')) newDraftReported = true;
      const chamber: ChamberName | null =
        u.chamber === 'H' ? 'House' : u.chamber === 'S' ? 'Senate' : null;
      if (!chamber) continue;
      if (text.includes('failed to pass final reading')) dayResults.set(chamber, false);
      else if (text.includes('passed final reading') && dayResults.get(chamber) !== false) dayResults.set(chamber, true);
    }
    for (const [chamber, passed] of dayResults) latest.set(chamber, passed);
    if (newDraftReported) latest.clear();
  }

  const order: ChamberName[] = ['House', 'Senate'];
  return {
    passed: order.filter((c) => latest.get(c) === true),
    failed: order.filter((c) => latest.get(c) === false),
  };
}

/** Escalation tier for an upcoming deadline, by days remaining. */
export type DeadlineTier = 'safe' | 'warning' | 'urgent';

export function getDeadlineTier(daysAway: number): DeadlineTier {
  if (daysAway <= 7) return 'urgent';
  if (daysAway <= 14) return 'warning';
  return 'safe';
}

/**
 * The deadline sentence shown on the kanban card's countdown chip tooltip AND
 * in the bill briefing's "Where it stands" card — kept here as ONE source so
 * the two never drift. `awaitingHearing` picks the committee-chair framing
 * (the bill fails if it isn't scheduled in time) over the neutral one used
 * once a hearing is on the calendar.
 */
export function formatDeadlineStanding(
  next: DeadlineEntry,
  daysAway: number,
  awaitingHearing: boolean,
): string {
  const dateLong = new Date(next.date + 'T00:00:00').toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
  });
  const remaining = daysAway <= 0 ? 'Due today.' : `${daysAway} day${daysAway === 1 ? '' : 's'} left.`;
  return awaitingHearing
    ? `If the committee chair doesn't schedule this bill by ${next.name} (${dateLong}), it fails. ${remaining}`
    : `${next.name} deadline: ${dateLong}. ${remaining}`;
}

/**
 * Returns the next upcoming deadline for a bill based on its current status,
 * referral type, chamber, and fiscal status. Returns null if all deadlines passed.
 */
export function getNextDeadline(
  billNumber: string,
  billStatus: BillStatus,
  committeeAssignment: string,
  deadlines: SessionDeadlines,
  today: string
): DeadlineEntry | null {
  const committees = parseCommittees(committeeAssignment);
  const referralType = getReferralType(committees.length);
  const chamber = getBillChamber(billNumber);
  const preCrossover = isPreCrossover(billStatus);
  const applicable = getApplicableDeadlines(referralType, chamber, preCrossover, deadlines, committeeAssignment);
  const currentIndex = COLUMN_INDEX[billStatus] ?? 0;

  // Find the next deadline that:
  // 1. Hasn't passed yet (date >= today), AND
  // 2. The bill hasn't already met (bill status is below the minimum required)
  const upcoming = applicable.filter((d) => {
    const requiredIndex = COLUMN_INDEX[d.minimumStatus] ?? 0;
    return d.date >= today && currentIndex < requiredIndex;
  });
  if (upcoming.length === 0) return null;
  return upcoming[0];
}

// --- Deadline Resolution ---

function resolveDate(
  entry: string | { HB: string; SB: string },
  chamber: Chamber
): string {
  if (typeof entry === 'string') return entry;
  return entry[chamber];
}

/**
 * Returns all deadlines applicable to this bill, in chronological order,
 * with the minimum status the bill must have reached by each deadline.
 * Minimum status indices are monotonically non-decreasing with date.
 * All dates use YYYY-MM-DD format for lexicographic comparison.
 */
export function getApplicableDeadlines(
  referralType: ReferralType,
  chamber: Chamber,
  preCrossover: boolean,
  deadlines: SessionDeadlines,
  committeeAssignment?: string
): DeadlineEntry[] {
  const d = deadlines.deadlines;
  const entries: DeadlineEntry[] = [];

  if (preCrossover) {
    if (referralType === 'triple') {
      entries.push({
        name: 'First Triple Referral Filing',
        date: resolveDate(d.first_triple_referral_filing, chamber),
        minimumStatus: 'waiting2' as BillStatus,
      });
    }

    if (referralType === 'double' || referralType === 'triple') {
      entries.push({
        name: 'First Lateral',
        date: d.first_lateral,
        minimumStatus: (referralType === 'triple' ? 'waiting3' : 'waiting2') as BillStatus,
      });
    }

    // Single referral SBs have a pre-crossover filing deadline (Mar 5).
    // Single referral HBs have a post-crossover filing deadline (Apr 9) — handled in the else branch.
    if (referralType === 'single' && chamber === 'SB') {
      entries.push({
        name: 'Single Referral Filing (SBs)',
        date: resolveDate(d.single_referral_filing, 'SB'),
        minimumStatus: 'waiting2' as BillStatus,
      });
    }

    entries.push({
      name: 'First Decking',
      date: d.first_decking,
      minimumStatus: 'passedCommittees' as BillStatus,
    });

    entries.push({
      name: 'First Crossover',
      date: d.first_crossover,
      minimumStatus: 'crossoverWaiting1' as BillStatus,
    });
  } else {
    if (referralType === 'triple') {
      entries.push({
        name: 'Second Triple Referral Filing',
        date: d.second_triple_referral_filing,
        minimumStatus: 'crossoverWaiting2' as BillStatus,
      });
    }

    if (referralType === 'double' || referralType === 'triple') {
      entries.push({
        name: 'Second Lateral',
        date: d.second_lateral,
        minimumStatus: (referralType === 'triple' ? 'crossoverWaiting3' : 'crossoverWaiting2') as BillStatus,
      });
    }

    if (referralType === 'single' && chamber === 'HB') {
      entries.push({
        name: 'Single Referral Filing (HBs)',
        date: resolveDate(d.single_referral_filing, 'HB'),
        minimumStatus: 'crossoverWaiting2' as BillStatus,
      });
    }

    entries.push({
      name: 'Second Decking',
      date: d.second_decking,
      minimumStatus: 'passedCommittees' as BillStatus,
    });

    entries.push({
      name: 'Second Crossover',
      date: d.second_crossover,
      minimumStatus: 'conferenceAssigned' as BillStatus,
    });
  }

  // --- Endgame deadlines (apply to all bills regardless of phase) ---

  // Final Decking: fiscal bills (FIN/WAM) get until May 1, non-fiscal until Apr 29
  const fiscal = committeeAssignment ? isFiscalBill(committeeAssignment) : false;
  entries.push({
    name: fiscal ? 'Final Decking (Fiscal)' : 'Final Decking (Non-Fiscal)',
    date: fiscal ? d.final_decking_fiscal : d.final_decking_non_fiscal,
    minimumStatus: 'transmittedGovernor' as BillStatus,
  });

  // Adjournment Sine Die: session over, bill must be signed or law
  entries.push({
    name: 'Adjournment Sine Die',
    date: d.adjournment_sine_die,
    minimumStatus: 'governorSigns' as BillStatus,
  });

  entries.sort((a, b) => a.date.localeCompare(b.date));
  return entries;
}

/**
 * Given today's date (YYYY-MM-DD), find the most recent deadline that has passed
 * and return it. Returns null if no deadlines have passed yet.
 */
export function getRelevantDeadline(
  referralType: ReferralType,
  chamber: Chamber,
  preCrossover: boolean,
  deadlines: SessionDeadlines,
  today: string,
  committeeAssignment?: string
): DeadlineEntry | null {
  const applicable = getApplicableDeadlines(referralType, chamber, preCrossover, deadlines, committeeAssignment);
  const passed = applicable.filter((d) => d.date <= today);
  if (passed.length === 0) return null;
  return passed[passed.length - 1];
}

// --- Top-Level Verdict ---

/** Statuses a bill can hold before any committee has taken it up. */
const PRE_REFERRAL_STATUSES: ReadonlySet<string> = new Set(['introduced', 'unassigned']);

export function isBillDead(
  bill: {
    bill_number: string;
    bill_status: BillStatus;
    committee_assignment: string | null;
  },
  statusUpdates: StatusUpdate[],
  deadlines: SessionDeadlines,
  today: string
): DeadBillResult {
  // An enacted bill became law. It cannot have failed, even if an earlier
  // deferral line or a deadline walk would otherwise say so.
  if (isEnacted(bill.bill_status)) {
    return { dead: false, reason: `Enacted into law (${bill.bill_status})` };
  }

  // Kill Condition 1: Explicit deferral / recommendation not adopted
  // This supersedes the deadline kill condition — committee action is the authoritative reason.
  const deferralUpdate = findPermanentDeferral(statusUpdates);
  if (deferralUpdate) {
    const committeeMatch = deferralUpdate.statustext.match(/committee(?:\(s\))?\s+on\s+(\S+)/i);
    const committee = committeeMatch ? committeeMatch[1] : 'committee';
    const text = deferralUpdate.statustext.toLowerCase();
    if (text.includes('recommendation was not adopted')) {
      return {
        dead: true,
        reason: `Recommendation not adopted by ${committee}`,
      };
    }
    return {
      dead: true,
      reason: `Deferred by ${committee}`,
    };
  }

  // Parse bill properties
  const committeeAssignment = bill.committee_assignment ?? '';
  const committees = parseCommittees(committeeAssignment);
  const referralType = getReferralType(committees.length);
  const chamber = getBillChamber(bill.bill_number);
  const preCrossover = isPreCrossover(bill.bill_status);

  // No committee referral yet: the bill is only dead once First Lateral has
  // passed (not on the day itself — it can still be referred then).
  // Only applies to bills still introduced/unassigned: any status showing a
  // hearing (scheduled, deferred, waiting, …) with no assignment is a data
  // gap, not a bill that was never referred, so it falls through to the
  // deadline walk.
  if (committees.length === 0 && PRE_REFERRAL_STATUSES.has(bill.bill_status)) {
    const firstDeadline: DeadlineEntry = {
      name: 'First Lateral',
      date: deadlines.deadlines.first_lateral,
      minimumStatus: 'waiting2' as BillStatus,
    };
    if (today > firstDeadline.date) {
      return {
        dead: true,
        reason: `No committee referral by ${firstDeadline.name} deadline (${firstDeadline.date})`,
        failedDeadline: firstDeadline,
      };
    }
    return {
      dead: false,
      reason: 'No committee referral yet, but First Lateral has not passed',
    };
  }

  // Kill Condition 2: Missed deadline
  // Walk deadlines chronologically and find the FIRST one the bill failed.
  // This gives a specific, actionable reason (e.g. "Missed First Lateral")
  // instead of always blaming the most recent deadline (e.g. Adjournment).
  const applicable = getApplicableDeadlines(referralType, chamber, preCrossover, deadlines, committeeAssignment);
  const passed = applicable.filter((d) => d.date <= today);

  if (passed.length === 0) {
    return {
      dead: false,
      reason: 'No applicable deadline has passed yet',
    };
  }

  const currentIndex = COLUMN_INDEX[bill.bill_status] ?? 0;

  // Find the earliest deadline the bill failed to meet
  const firstFailed = passed.find((d) => {
    const requiredIndex = COLUMN_INDEX[d.minimumStatus] ?? 0;
    return currentIndex < requiredIndex;
  });

  if (firstFailed) {
    return {
      dead: true,
      reason: `Missed ${firstFailed.name} deadline (${firstFailed.date})`,
      failedDeadline: firstFailed,
    };
  }

  // Bill met all passed deadlines
  const lastPassed = passed[passed.length - 1];
  return {
    dead: false,
    reason: `Bill meets all passed deadlines through ${lastPassed.name} (${lastPassed.date}). Status "${bill.bill_status}" (index ${currentIndex}) is on track.`,
  };
}
