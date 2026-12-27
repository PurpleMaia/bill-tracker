// ==============================================
// WRITER HEARING — which hearing a testimony is for, and when to send it
// ==============================================
// The testimony writer and its letterhead both need the committee that will
// actually hear the bill, not every committee on its referral path.

import type { BillStatus } from '@/db/types';
import { committeeFullName, type CommitteeNameMap } from '@/lib/testimony/committees';
import { parseHearingCommittee } from '@/lib/testimony/hearing-highlights';
import { getTestimonyDeadline } from '@/lib/testimony/hearing-schedule';
import { isTestimonyUrgent } from '@/lib/testimony/testimony-eligibility';
import { isCurrentRoundTestimony, roundLabel, type TestimonyRound } from '@/lib/testimony/testimony-round';

const HOUR_MS = 60 * 60 * 1000;
const WINDOW_MS = 24 * HOUR_MS;

export interface WriterHearingInput {
  billStatus: string;
  latestStatusText: string | null;
  /** The bill's round now. */
  currentRound: TestimonyRound;
  /** The open testimony's round; null before its first save. */
  testimonyRound: TestimonyRound | null;
  /** Why testimony can't be written now (enacted, failed, hearing held); null while it can. */
  closedReason: string | null;
  now: Date;
}

export type WriterHearing =
  /** `dueAt` is 24 hours before the hearing; `late` once it has passed but the hearing hasn't started. */
  | { kind: 'scheduled'; committee: string | null; hearingAt: Date; dueAt: Date; late: boolean; urgent: boolean }
  | { kind: 'timeUnknown'; committee: string | null }
  | { kind: 'waiting'; committee: string | null }
  /** Written for an earlier hearing; the bill has moved on. */
  | { kind: 'earlier'; nowAt: string }
  | { kind: 'closed'; reason: string };

/**
 * The committee step a testimony goes to ("EDN", "AGL/WTL"), or null when there
 * is none. For the bill's current round, a hearing notice names it best; a
 * testimony for an earlier round keeps the committee it was written for.
 */
export function testimonyCommittee({
  billStatus,
  latestStatusText,
  currentRound,
  testimonyRound,
}: Pick<WriterHearingInput, 'billStatus' | 'latestStatusText' | 'currentRound' | 'testimonyRound'>): string | null {
  if (testimonyRound && !isCurrentRoundTestimony(testimonyRound, currentRound)) return testimonyRound.committee;
  if (currentRound.chamber === 'conference') return null;
  const noticed = isTestimonyUrgent(billStatus as BillStatus) ? parseHearingCommittee(latestStatusText) : null;
  return noticed ?? currentRound.committee;
}

/** "House Education (EDN)" for the letterhead; the bare code when its name isn't known. */
export function letterheadCommittee(code: string | null, names: CommitteeNameMap): string | null {
  if (!code) return null;
  const name = committeeFullName(code, names);
  return name.replace(/\s/g, '').toUpperCase() === code.replace(/\s/g, '').toUpperCase() ? code : `${name} (${code})`;
}

/** What the writer says about the hearing this testimony is for. */
export function writerHearing(input: WriterHearingInput): WriterHearing {
  const { billStatus, latestStatusText, currentRound, testimonyRound, closedReason, now } = input;
  if (testimonyRound && !isCurrentRoundTestimony(testimonyRound, currentRound)) {
    return { kind: 'earlier', nowAt: roundLabel(currentRound) };
  }
  if (closedReason) return { kind: 'closed', reason: closedReason };
  const committee = testimonyCommittee(input);
  if (!isTestimonyUrgent(billStatus as BillStatus)) return { kind: 'waiting', committee };
  const { hearingAt, urgent } = getTestimonyDeadline({ billStatus: billStatus as BillStatus, latestStatusText, now });
  if (!hearingAt) return { kind: 'timeUnknown', committee };
  const dueAt = new Date(hearingAt.getTime() - WINDOW_MS);
  return { kind: 'scheduled', committee, hearingAt, dueAt, late: now >= dueAt, urgent };
}

/** "3 days left", "23 hours left", "40 minutes left". Rounds down, so it never promises too much. */
export function timeLeftLabel(dueAt: Date, now: Date): string {
  const ms = Math.max(0, dueAt.getTime() - now.getTime());
  const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'} left`;
  if (ms >= 48 * HOUR_MS) return count(Math.floor(ms / (24 * HOUR_MS)), 'day');
  if (ms >= HOUR_MS) return count(Math.floor(ms / HOUR_MS), 'hour');
  return count(Math.max(1, Math.floor(ms / 60000)), 'minute');
}
