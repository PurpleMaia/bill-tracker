import { isEnacted } from '@/lib/bills/dead-bill';
import { isSessionOver } from '@/lib/bills/session-years';
import { getGovernorStage } from '@/lib/legislators/governor-contact';
import { isConferenceStatus } from '@/lib/testimony/conferees';
import { HAWAII_TIME_ZONE } from '@/lib/testimony/hearing-schedule';
import { currentTestimonyRound } from '@/lib/testimony/testimony-round';
import type { StatusLine } from '@/lib/testimony/committees';

/**
 * Who a contact goes to, by where the bill is. What it asks for also depends on
 * where the person stands: see contact-ask.ts.
 * - `hearing`      — waiting on a committee, whose chair decides on a hearing.
 * - `conference`   — in conference, for the conferees to settle.
 * - `governor`     — with the Governor, to sign or veto.
 * - `intentToVeto` — on the Governor's intent-to-veto list.
 * - `override`     — vetoed, for legislators to override or leave.
 */
export type ContactStage = 'hearing' | 'conference' | 'governor' | 'intentToVeto' | 'override';

export const CONTACT_STAGES: readonly ContactStage[] = [
  'hearing',
  'conference',
  'governor',
  'intentToVeto',
  'override',
];

/** The button that starts it, the same everywhere: who to contact, not what to ask. */
export function contactButtonLabel(stage: ContactStage | null): string {
  return stage === 'governor' || stage === 'intentToVeto' ? 'Contact Governor' : 'Contact legislator';
}

export type ContactMethod = 'email' | 'call' | 'form' | 'meeting' | 'other';

export const CONTACT_METHODS: readonly ContactMethod[] = ['email', 'call', 'form', 'meeting', 'other'];

export const CONTACT_METHOD_LABELS: Record<ContactMethod, string> = {
  email: 'Email',
  call: 'Phone call',
  form: 'Online form',
  meeting: 'Meeting',
  other: 'Other',
};

export function isContactStage(value: unknown): value is ContactStage {
  return typeof value === 'string' && (CONTACT_STAGES as readonly string[]).includes(value);
}

/** Most recipients one "Mark as contacted" save may log (enforced server-side too). */
export const MAX_CONTACT_RECIPIENTS = 20;

export function isContactMethod(value: unknown): value is ContactMethod {
  return typeof value === 'string' && (CONTACT_METHODS as readonly string[]).includes(value);
}

/**
 * Statuses where the bill is waiting for a committee to schedule its hearing —
 * the only pre-conference statuses where asking for a hearing makes sense. A
 * scheduled bill already has one (that's a time for testimony), and a deferred
 * or unreferred bill has no chair to ask.
 */
const AWAITING_HEARING_STATUSES: ReadonlySet<string> = new Set([
  'introduced',
  'waiting2',
  'waiting3',
  'crossoverWaiting1',
  'crossoverWaiting2',
  'crossoverWaiting3',
]);

export interface ContactStageInput {
  status: string | null | undefined;
  dead: boolean;
  /** The bill's latest status line — tells a final veto from an intent to veto. */
  latestStatusText?: string | null;
  /** The full history has a final veto, even if the latest line isn't it. */
  finalVeto?: boolean;
  /** False while neither chamber has appointed conferees: there is no one to ask yet. */
  confereesNamed?: boolean;
  /** The bill's session: nobody is left to ask once it is over. */
  year?: number | null;
  archived?: boolean;
}

/**
 * Where contacting someone can move this bill right now, or null when there
 * is no one useful to contact: enacted, failed, from a past session, or between stages (e.g. a
 * hearing is already scheduled, or conferees aren't appointed yet).
 */
export function getContactStage({ status, dead, latestStatusText, finalVeto, confereesNamed, year, archived }: ContactStageInput): ContactStage | null {
  if (isEnacted(status) || isSessionOver({ year, archived })) return null;
  const governor =
    finalVeto && status === 'vetoList'
      ? 'vetoed'
      : getGovernorStage(status, latestStatusText ? [{ statustext: latestStatusText }] : []);
  if (governor) {
    if (dead) return null;
    if (governor === 'vetoed') return 'override';
    return governor === 'intentToVeto' ? 'intentToVeto' : 'governor';
  }
  if (dead) return null;
  if (isConferenceStatus(status)) return confereesNamed === false ? null : 'conference';
  if (status && AWAITING_HEARING_STATUSES.has(status)) return 'hearing';
  return null;
}

/**
 * A Capitol status date ("4/15/2026", or ISO "2026-04-15…") as YYYY-MM-DD;
 * null when it can't be read.
 */
export function parseStatusDate(date: string | null | undefined): string | null {
  const text = date?.trim();
  if (!text) return null;
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (us) {
    const [, m, d, y] = us;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  return iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : null;
}

/** The Hawaiʻi calendar day (YYYY-MM-DD) of an instant. */
export function hawaiiDay(instant: string | Date): string {
  // en-CA formats as YYYY-MM-DD.
  return new Date(instant).toLocaleDateString('en-CA', { timeZone: HAWAII_TIME_ZONE });
}

/**
 * The committee a `hearing` contact asks: the chamber hearing the bill and its
 * committee step (joint referrals joined with '/', "AGR/WAL") — a testimony
 * round without conference.
 */
export interface ContactRound {
  chamber: 'house' | 'senate' | null;
  committee: string;
}

/** The bill fields `contactRoundFor` reads (a `Bill` or `BillDetails` fits). */
export interface ContactRoundBill {
  bill_number: string;
  current_bill_status: string | null;
  current_committee?: string[] | null;
  /** Server-resolved committee step (a `Bill` from the list carries it, with no history). */
  committee_step?: string[] | null;
  committee_assignment?: string | null;
  updates?: StatusLine[] | null;
  dead: boolean;
}

/**
 * The committee a hearing request for this bill goes to right now, or null
 * when the bill isn't waiting on a committee (or the step can't be worked out).
 * The same round testimony uses, so the two features agree on "new committee".
 */
export function contactRoundFor(bill: ContactRoundBill): ContactRound | null {
  const round = currentTestimonyRound({
    billNumber: bill.bill_number,
    billStatus: bill.current_bill_status || null,
    // Prefer the server-resolved step: a list `Bill` has no history, so the
    // live inference below would fall back to the first referral.
    currentCommittee: bill.committee_step?.length ? bill.committee_step : (bill.current_committee ?? null),
    committeeAssignment: bill.committee_assignment ?? null,
    updates: bill.updates,
    dead: bill.dead,
  });
  if (!round.committee || round.chamber === 'conference') return null;
  return { chamber: round.chamber, committee: round.committee };
}

/** Same committee (case-insensitive); chambers must agree when both are known. */
function sameCommittee(contact: { chamber?: string | null; committee: string }, round: ContactRound): boolean {
  if (contact.committee.toUpperCase() !== round.committee.toUpperCase()) return false;
  return !contact.chamber || !round.chamber || contact.chamber === round.chamber;
}

/** The fields of a logged contact this module needs. */
export interface ContactRecord {
  billId: string;
  stage: ContactStage;
  contactedAt: string;
  /** Set on `hearing` contacts logged with their committee; null/absent otherwise. */
  chamber?: string | null;
  committee?: string | null;
}

/**
 * True when one of `contacts` already answers the bill's current ask.
 *
 * A `hearing` contact that recorded its committee covers the bill exactly while
 * the bill waits on that same committee: moving to the next committee asks
 * again, and unrelated status lines in between don't. Every other contact
 * (other stages, or rows logged before committees were recorded, or when the
 * current committee is unknown) covers it when it has the same stage and was
 * made on or after the day the bill last moved; without a readable status
 * date, any same-stage contact counts.
 */
export function coversCurrentStage(
  contacts: readonly ContactRecord[],
  stage: ContactStage,
  latestUpdateDate: string | null | undefined,
  round?: ContactRound | null,
): boolean {
  const since = parseStatusDate(latestUpdateDate);
  return contacts.some((contact) => {
    if (contact.stage !== stage) return false;
    if (stage === 'hearing' && round && contact.committee) {
      return sameCommittee({ chamber: contact.chamber, committee: contact.committee }, round);
    }
    return since === null || hawaiiDay(contact.contactedAt) >= since;
  });
}

const METHOD_DEEDS: Record<ContactMethod, string> = {
  email: 'emailed',
  call: 'called',
  form: 'sent the form',
  meeting: 'met with them',
  other: 'reached out',
};

/** "You emailed Oli Example on Feb 10": one logged contact, for a list of several. */
export function contactLine(contact: { recipient: string; method: ContactMethod; contactedAt: string; contactedBy: string; mine: boolean }): string {
  const { recipient, method } = contact;
  const deed: Record<ContactMethod, string> = {
    email: `emailed ${recipient}`,
    call: `called ${recipient}`,
    form: `sent a form to ${recipient}`,
    meeting: `met with ${recipient}`,
    other: `reached out to ${recipient}`,
  };
  return `${contact.mine ? 'You' : contact.contactedBy} ${deed[method]} on ${contactDay(contact.contactedAt)}`;
}

function contactDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: HAWAII_TIME_ZONE });
}

/** "You emailed on Feb 10", "Kai Sample called on Feb 9 (and 2 others)". Null with no records. */
export function contactSentence(
  records: readonly { method: ContactMethod; contactedAt: string; contactedBy: string; mine: boolean }[],
): string | null {
  const shown = records.find((r) => r.mine) ?? records[0];
  if (!shown) return null;
  const people = new Set(records.map((r) => (r.mine ? 'mine' : r.contactedBy)));
  const others = people.size - 1;
  const day = contactDay(shown.contactedAt);
  return `${shown.mine ? 'You' : shown.contactedBy} ${METHOD_DEEDS[shown.method]} on ${day}${others > 0 ? ` (and ${others} other${others === 1 ? '' : 's'})` : ''}`;
}

/** The minimal bill shape the opportunity list reads (a `Bill` fits). */
export interface ContactableBill {
  id: string;
  bill_number: string;
  year?: number | null;
  current_bill_status: string;
  dead: boolean;
  committee_assignment?: string | null;
  current_committee?: string[] | null;
  committee_step?: string[] | null;
  archived: boolean;
  latest_update: { statustext: string; date: string } | null;
  final_veto?: boolean;
  conferees_named?: boolean;
}

const MOST_PRESSING: readonly ContactStage[] = ['override', 'intentToVeto', 'governor', 'conference', 'hearing'];

export interface ContactOpportunity<B extends ContactableBill, C extends ContactRecord> {
  bill: B;
  /** The current ask; null for a bill in `earlier` (nothing to ask right now). */
  stage: ContactStage | null;
  /** Every logged contact for the bill, newest first (any stage). */
  contacts: C[];
  /** A contact already answers the current ask. */
  covered: boolean;
  /** The committee a hearing request goes to now (`hearing` stage only). */
  round: ContactRound | null;
}

/**
 * Splits bills into those to contact now (no contact yet for the current ask),
 * those already contacted for it, and `earlier`: bills with past contacts but
 * nothing to ask right now (e.g. the hearing was scheduled). Archived bills and
 * bills with neither an ask nor contacts are dropped. To-contact bills go by how
 * soon the ask is decided (vetoes, the Governor, conference, hearings), then keep the
 * caller's order; the other two sort by latest contact, newest first.
 */
export function buildContactOpportunities<B extends ContactableBill, C extends ContactRecord>(
  bills: readonly B[],
  contacts: readonly C[],
): {
  toContact: ContactOpportunity<B, C>[];
  contacted: ContactOpportunity<B, C>[];
  earlier: ContactOpportunity<B, C>[];
} {
  const byBill = new Map<string, C[]>();
  for (const contact of contacts) {
    const list = byBill.get(contact.billId) ?? [];
    list.push(contact);
    byBill.set(contact.billId, list);
  }
  for (const list of byBill.values()) {
    list.sort((a, b) => b.contactedAt.localeCompare(a.contactedAt));
  }

  const toContact: ContactOpportunity<B, C>[] = [];
  const contacted: ContactOpportunity<B, C>[] = [];
  const earlier: ContactOpportunity<B, C>[] = [];
  const seen = new Set<string>();

  for (const bill of bills) {
    if (seen.has(bill.id) || bill.archived) continue;
    seen.add(bill.id);
    const stage = getContactStage({
      status: bill.current_bill_status,
      dead: bill.dead,
      latestStatusText: bill.latest_update?.statustext ?? null,
      finalVeto: bill.final_veto,
      confereesNamed: bill.conferees_named,
      year: bill.year,
    });
    const billContacts = byBill.get(bill.id) ?? [];
    if (!stage) {
      if (billContacts.length > 0) earlier.push({ bill, stage: null, contacts: billContacts, covered: false, round: null });
      continue;
    }
    const round = stage === 'hearing' ? contactRoundFor(bill) : null;
    const covered = coversCurrentStage(billContacts, stage, bill.latest_update?.date, round);
    (covered ? contacted : toContact).push({ bill, stage, contacts: billContacts, covered, round });
  }

  const newestFirst = (a: ContactOpportunity<B, C>, b: ContactOpportunity<B, C>) =>
    b.contacts[0].contactedAt.localeCompare(a.contacts[0].contactedAt);
  toContact.sort((a, b) => MOST_PRESSING.indexOf(a.stage!) - MOST_PRESSING.indexOf(b.stage!));
  contacted.sort(newestFirst);
  earlier.sort(newestFirst);
  return { toContact, contacted, earlier };
}
