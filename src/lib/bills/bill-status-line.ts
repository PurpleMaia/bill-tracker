// PURE wording and colour for "where is this bill right now", shared by the
// Find Bills cards, the recommendations and the bill details header, so a bill
// never reads one way in the list and another way when it is opened.
import type { BillCompanion } from '@/types/legislation';
import { getLegislativePhase } from '@/lib/bills/kanban-columns';
import { companionHeadline, hasLiveCompanion, plainNumber } from '@/lib/bills/companions';
import { isEnacted, getBillChamber } from '@/lib/bills/dead-bill';
import { parseActNumber } from '@/lib/bills/bill-briefing-facts';
import { getGovernorStage } from '@/lib/legislators/governor-contact';
import { HAWAII_TIME_ZONE, parseHearingDatetime } from '@/lib/testimony/hearing-schedule';
import {
  committeeFullName,
  inferCurrentCommittee,
  jointReferralPartners,
  type CommitteeNameMap,
} from '@/lib/testimony/committees';
import type { BillStatus } from '@/db/types';

/** The phase tint a bill wears, plus the two ways a stopped bill can read. */
export type BillTone = 'first' | 'crossover' | 'conference' | 'governor' | 'vetoed' | 'law' | 'failed' | 'moving';

export interface BillStatusInput {
  bill_number: string;
  status: string | null | undefined;
  dead: boolean;
  companion?: BillCompanion | null;
}

/** Background and text colour per tone. */
export const TONE_CLASS: Record<BillTone, { bg: string; text: string }> = {
  first: { bg: 'bg-ulu-100', text: 'text-ulu' },
  crossover: { bg: 'bg-sand', text: 'text-alaea-800' },
  conference: { bg: 'bg-uala-100', text: 'text-uala' },
  governor: { bg: 'bg-alaea-100', text: 'text-alaea-800' },
  vetoed: { bg: 'bg-veto-100', text: 'text-veto' },
  law: { bg: 'bg-kalo-100', text: 'text-kalo' },
  failed: { bg: 'bg-lehua-100', text: 'text-lehua' },
  moving: { bg: 'bg-ochre-100', text: 'text-alaea-800' },
};

/**
 * Progress bar colours: soft steps behind a bold current one (a
 * round point on cards, a full step in bill details). Blue while a bill
 * is moving; once it has an outcome, the colour of its status. A law has no
 * point, so its steps are bold.
 */
const MOVING_TRACK = { step: 'bg-ulu-300', point: 'bg-ulu' };
export const TRACK_FILL: Record<BillTone, { step: string; point: string }> = {
  first: MOVING_TRACK,
  crossover: MOVING_TRACK,
  conference: MOVING_TRACK,
  governor: MOVING_TRACK,
  vetoed: { step: 'bg-veto-600/50', point: 'bg-veto-600' },
  law: { step: 'bg-kalo-600', point: 'bg-kalo-600' },
  failed: { step: 'bg-lehua/50', point: 'bg-lehua' },
  moving: { step: 'bg-ochre/50', point: 'bg-ochre' },
};

/** On the Governor's veto list, but not vetoed: the bill can still become law. */
function mayBeVetoed(status: string | null | undefined, latestText: string | null | undefined): boolean {
  if (status !== 'vetoList' || !latestText) return false;
  const stage = getGovernorStage(status, [{ statustext: latestText }]);
  return !!stage && stage !== 'vetoed';
}

/** The colour a bill wears: the tint of its board column, unless it stopped. */
export function billTone({ status, dead, companion }: Omit<BillStatusInput, 'bill_number'>): BillTone {
  const phase = getLegislativePhase(status);
  // Some rows are flagged dead after they became law; law wins.
  if (phase === 'enacted') return 'law';
  if (hasLiveCompanion({ dead, companion })) return 'moving';
  // Anything on the veto list sits in the Vetoed column, so it wears that colour
  // even when it is also flagged dead or is only expected to be vetoed.
  if (phase === 'vetoed') return 'vetoed';
  return dead ? 'failed' : phase;
}

const HEARING_STATUS = /^(crossoverS|s)cheduled[123]$|^conferenceScheduled$/;

const PLAIN_PHRASE: Record<string, string> = {
  introduced: 'Waiting for 1st hearing',
  scheduled1: '1st hearing set',
  waiting2: 'Waiting for 2nd hearing',
  scheduled2: '2nd hearing set',
  waiting3: 'Waiting for 3rd hearing',
  scheduled3: '3rd hearing set',
  crossoverWaiting1: 'Waiting for 1st hearing',
  crossoverScheduled1: '1st hearing set',
  crossoverWaiting2: 'Waiting for 2nd hearing',
  crossoverScheduled2: '2nd hearing set',
  crossoverWaiting3: 'Waiting for 3rd hearing',
  crossoverScheduled3: '3rd hearing set',
  passedCommittees: 'Passed committees',
  conferenceAssigned: 'Waiting for conferees',
  conferenceScheduled: 'In conference',
  conferencePassed: 'Passed conference',
  transmittedGovernor: 'With the Governor',
  vetoList: 'Vetoed',
  governorSigns: 'Signed into law',
  lawWithoutSignature: 'Became law',
};

function stoppedPhrase(status: string | null | undefined): string {
  if (status === 'vetoList') return 'Vetoed';
  if (status === 'transmittedGovernor') return 'Did not become law';
  if (status === 'conferencePassed' || status === 'passedCommittees') return 'Failed final reading';
  if (status?.startsWith('conference')) return 'Failed in conference';
  return 'Failed in committee';
}

function hawaiiDate(at: Date, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en-US', { ...options, timeZone: HAWAII_TIME_ZONE }).format(at);
}

/** The hearing a scheduled bill is waiting for, read from its latest update. */
export function scheduledHearing(status: string | null | undefined, latestText: string | null | undefined): Date | null {
  if (!status || !HEARING_STATUS.test(status) || !latestText) return null;
  return parseHearingDatetime(latestText);
}

/**
 * The few words under a bill's number. They name what happens next, so a list
 * can be read down the left edge ("Hearing Fri, Feb 12").
 */
export function billStatusPhrase(
  bill: BillStatusInput,
  latestText: string | null | undefined,
  now: Date,
): string {
  const hearing = scheduledHearing(bill.status, latestText);
  if (hearing && !bill.dead) {
    const day = hawaiiDate(hearing, { weekday: 'short', month: 'short', day: 'numeric' });
    return `${hearing > now ? 'Hearing' : 'Heard'} ${day}`;
  }
  return billStagePhrase(bill, latestText);
}

/** billStatusPhrase without the hearing's date, for a list that shows the date beside it. */
export function billStagePhrase(bill: BillStatusInput, latestText: string | null | undefined): string {
  const { status, dead, companion } = bill;
  if (status && isEnacted(status as BillStatus)) return PLAIN_PHRASE[status];
  if (companion && hasLiveCompanion({ dead, companion })) return companionHeadline(companion);
  if (dead) return stoppedPhrase(status);
  if (mayBeVetoed(status, latestText)) return 'May be vetoed';
  if (status && /deferred/i.test(status)) return 'Deferred';
  return (status && PLAIN_PHRASE[status]) || 'No status yet';
}

/** One line for a stopped bill whose companion carries the idea on; null otherwise. */
export function companionNote(bill: Pick<BillStatusInput, 'dead' | 'companion' | 'status'>): string | null {
  if (!bill.companion || billTone(bill) !== 'moving') return null;
  const number = plainNumber(bill.companion.bill_number);
  return bill.companion.enacted
    ? `This bill stopped, but its companion ${number} became law.`
    : `This bill stopped, but its companion ${number} is still moving.`;
}

/** "HB1427" → "HB 1427". */
export function spacedNumber(billNumber: string): string {
  return billNumber.replace(/^([A-Z]+)(\d)/i, '$1 $2');
}

/** The chamber working on the bill at this status. */
export function currentChamber(billNumber: string, status: string | null | undefined): 'House' | 'Senate' {
  const home = getBillChamber(billNumber) === 'SB' ? 'Senate' : 'House';
  if (!status?.startsWith('crossover')) return home;
  return home === 'House' ? 'Senate' : 'House';
}

/** "AGR" → "House Agriculture". Names already carrying their chamber are left alone. */
export function committeeName(code: string, names: CommitteeNameMap, chamber: 'House' | 'Senate'): string {
  const parts = code.split('/').map((c) => committeeFullName(c, names).replace(/^(?:House|Senate)\s+/i, ''));
  return `${chamber} ${parts.join(' and ')}`;
}

/** A sentence whose opening words are set in bold. */
export interface LeadSentence {
  lead: string;
  rest: string;
}

/** The header line: when the hearing is and where, or what the bill is waiting for. */
export function billWhenLine(
  bill: BillStatusInput & { committee_assignment?: string | null },
  updates: ReadonlyArray<{ statustext: string; date: string }>,
  names: CommitteeNameMap,
  now: Date,
  /** Why a stopped bill stopped (explainDeadBill().summary). */
  stoppedSummary?: string | null,
): LeadSentence {
  const latest = updates[0]?.statustext ?? null;
  const tone = billTone(bill);
  const phrase = billStatusPhrase(bill, latest, now);

  if (tone === 'moving' && bill.companion) {
    const number = plainNumber(bill.companion.bill_number);
    return bill.companion.enacted
      ? { lead: `Stopped, but became law as ${number}`, rest: '. The companion bill carried the same idea through.' }
      : { lead: `Stopped, but moving as ${number}`, rest: '. The companion bill carries the same idea on.' };
  }
  if (tone === 'law') {
    const act = parseActNumber(updates);
    return { lead: phrase, rest: act ? ` as Act ${act}` : '' };
  }
  if (bill.dead) return { lead: phrase, rest: stoppedSummary ? `. ${stoppedSummary}` : '' };

  const hearing = scheduledHearing(bill.status, latest);
  const chamber = currentChamber(bill.bill_number, bill.status);
  if (hearing && latest) {
    const day = hawaiiDate(hearing, { weekday: 'long', month: 'short', day: 'numeric' });
    const time = hawaiiDate(hearing, { hour: 'numeric', minute: '2-digit' });
    const code = /heard by ([A-Z]{2,4}(?:\/[A-Z]{2,4})*)/.exec(latest)?.[1] ?? /[Cc]ommittee(?:\(s\))? on ([A-Z]{2,4}(?:\/[A-Z]{2,4})*)/.exec(latest)?.[1];
    const room = /room (\d+)/i.exec(latest)?.[1];
    const place = [code && committeeName(code, names, chamber), room && `room ${room}`].filter(Boolean).join(', ');
    return {
      lead: `${hearing > now ? 'Hearing' : 'Heard'} ${day} at ${time}`,
      rest: place ? `, ${place}` : '',
    };
  }
  if (/waiting/i.test(bill.status ?? '') || bill.status === 'introduced') {
    const code = inferCurrentCommittee(bill.committee_assignment ?? null, [...updates]);
    if (code) {
      const step = jointReferralPartners(bill.committee_assignment, code).join('/');
      return { lead: phrase, rest: ` in ${committeeName(step, names, chamber)}` };
    }
  }
  return { lead: phrase, rest: '' };
}

/** Where a bill sits, for the sentence under its progress bar. */
export function billWhereLine(
  bill: BillStatusInput & { committee_assignment?: string | null },
  updates: ReadonlyArray<{ statustext: string; date: string }>,
  names: CommitteeNameMap,
  extra: {
    /** explainDeadBill() copy, for a stopped bill. */
    stoppedSummary?: string | null;
    /** The next deadline as a sentence, for a bill waiting on a hearing. */
    deadlineSentence?: string | null;
    /** What the status means, for statuses outside committee. */
    description?: string | null;
  } = {},
): LeadSentence {
  const { status } = bill;
  const tone = billTone(bill);
  const chamber = currentChamber(bill.bill_number, status);
  const inCommittee = !!status && /^(introduced|(waiting|scheduled|deferred)[123]|crossover\w+)$/.test(status);
  const referral = (bill.committee_assignment ?? '')
    .split(',')
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);
  const code = inCommittee ? inferCurrentCommittee(bill.committee_assignment ?? null, [...updates]) : null;
  const at = code ? referral.findIndex((r) => r.split('/').includes(code)) : -1;

  if (tone === 'failed' || tone === 'moving') {
    const moving = tone === 'moving' && bill.companion
      ? ` ${plainNumber(bill.companion.bill_number)} ${bill.companion.enacted ? 'became law' : 'is still moving'}.`
      : '';
    if (at < 0) return { lead: '', rest: `${extra.stoppedSummary ?? extra.description ?? ''}${moving}`.trim() };
    const committee = committeeName(referral[at], names, chamber);
    const deferred = /defer/i.test(updates[0]?.statustext ?? '') || /deferred/i.test(status ?? '');
    return deferred
      ? { lead: committee, rest: ` deferred it, so it stopped here.${moving}` }
      : { lead: committee, rest: ` is where it stopped. ${extra.stoppedSummary ?? ''}${moving}`.trimEnd() };
  }
  if (at < 0) return { lead: '', rest: extra.description ?? '' };

  const next = referral.slice(at + 1).map((r) => committeeName(r, names, chamber));
  const after = next.length === 0
    ? 'It is the last committee in this chamber.'
    : next.length === 1
      ? `${next[0]} comes next.`
      : `${next[0]} comes next, then ${next.slice(1).join(', then ')}.`;
  return {
    lead: committeeName(referral[at], names, chamber),
    rest: ` has it now. ${after}${extra.deadlineSentence ? ` ${extra.deadlineSentence}` : ''}`,
  };
}
