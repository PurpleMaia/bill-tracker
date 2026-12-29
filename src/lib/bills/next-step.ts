// PURE: what a bill needs next and by when, for the board card and the
// spreadsheet row, so the two never say different things about one bill.
import type { BillStatus } from '@/db/types';
import type { Bill } from '@/types/legislation';
import type { LegislatorContact } from '@/types/contacts';
import { getNextDeadline, type DeadlineEntry } from '@/lib/bills/dead-bill';
import { isAwaitingHearing } from '@/lib/bills/kanban-columns';
import { isSessionOver } from '@/lib/bills/session-years';
import { todayHawaii } from '@/lib/core/utils';
import { coversCurrentStage, getContactStage, type ContactStage } from '@/lib/legislators/contact-stage';
import { getTestimonyDeadline, type TestimonyDeadline } from '@/lib/testimony/hearing-schedule';
import { deadlinesForYear } from '@/lib/testimony/session-deadlines';
import { getTestimonyEligibility, hasCommitteeRecommendation } from '@/lib/testimony/testimony-eligibility';

/** A contact this close to its deadline gets the filled Salmon button. */
const DUE_SOON_DAYS = 2;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface NextStep {
  /** The next session deadline the bill has yet to meet. */
  nextDeadline: DeadlineEntry | null;
  deadlineDaysAway: number | null;
  /** It fails unless a hearing is set by `nextDeadline`. */
  needsHearingBy: boolean;
  /** Null for a failed bill. */
  testimonyDeadline: TestimonyDeadline | null;
  hearingAt: Date | null;
  /** The committee has already voted, whatever the notice's date says. */
  recommended: boolean;
  testimonyOpen: boolean;
  /** Set only when `act`. */
  contactStage: ContactStage | null;
  /** Logged contacts for this bill. */
  billContacts: LegislatorContact[];
  /** Someone has made contact for the current stage. */
  contactCovered: boolean;
  /** The one thing to do now, or null. */
  action: 'testimony' | 'contact' | null;
  /** Both can be open at once; the card shows both. */
  testimony: boolean;
  contact: boolean;
  /** `action` is due within two days. */
  soon: boolean;
  /** The team has already testified, so the viewer's own would be an extra one. */
  teamDone: boolean;
}

type NextStepBill = Pick<
  Bill,
  'id' | 'bill_number' | 'year' | 'dead' | 'current_bill_status' | 'committee_assignment' | 'latest_update' | 'final_veto' | 'conferees_named'
> & Partial<Pick<Bill, 'archived'>>;

/** What the testimony button says, wherever it is. */
export function testimonyButtonLabel({ state, teamDone }: { state?: 'draft' | 'submitted'; teamDone: boolean }): string {
  if (state === 'draft') return 'Finish your draft';
  return teamDone ? 'Add your own testimony' : 'Write testimony';
}

export function billNextStep(
  bill: NextStepBill,
  { act, testimonyState, teamTestified = false, contacts, now }: {
    /** The viewer can act on this bill: signed in, on their own board. */
    act: boolean;
    /** The viewer's own testimony for the current hearing. */
    testimonyState?: 'draft' | 'submitted';
    /** A teammate has sent theirs for it. Unless the viewer has begun their own, nothing is late. */
    teamTestified?: boolean;
    /** Null while they load: no contact step then, so it doesn't flash. */
    contacts: LegislatorContact[] | null;
    now: Date;
  },
): NextStep {
  const status = bill.current_bill_status as BillStatus;
  const latestStatusText = bill.latest_update?.statustext ?? null;
  const today = todayHawaii(now);

  const nextDeadline = !bill.dead && bill.committee_assignment && bill.current_bill_status
    ? getNextDeadline(bill.bill_number, status, bill.committee_assignment, deadlinesForYear(bill.year), today)
    : null;
  const deadlineDaysAway = nextDeadline
    ? Math.ceil((new Date(nextDeadline.date + 'T00:00:00').getTime() - now.getTime()) / DAY_MS)
    : null;
  const needsHearingBy = nextDeadline !== null && isAwaitingHearing(bill.current_bill_status);

  // Not pre-gated on the status: getTestimonyDeadline also closes testimony for a bill
  // whose committee already recommended once its hearing has passed.
  const testimonyDeadline = bill.dead ? null : getTestimonyDeadline({ billStatus: status, latestStatusText, now });
  const hearingAt = testimonyDeadline?.hearingAt ?? null;
  const recommended = !bill.dead && hasCommitteeRecommendation(latestStatusText ?? '');
  // Same eligibility rules as the dialog and testimony page (closed in conference and
  // later, and after the final hearing deadline).
  const testimonyOpen =
    !recommended &&
    !!testimonyDeadline &&
    !testimonyDeadline.hearingPassed &&
    !!hearingAt &&
    getTestimonyEligibility({
      dead: bill.dead,
      billStatus: status,
      committeeAssignment: bill.committee_assignment ?? null,
      deadlines: deadlinesForYear(bill.year),
      today,
      hearingPassed: testimonyDeadline.hearingPassed,
      latestStatusText,
      billYear: bill.year,
    }).allowed;

  const canAct = act && !bill.dead && !isSessionOver(bill);
  const testimony = canAct && testimonyOpen && testimonyState !== 'submitted';
  // Somewhere a contact can move the bill, and nobody on the team has made one for
  // this stage yet (same rule as Take Action's "Need to contact").
  const contactStage = canAct
    ? getContactStage({ status: bill.current_bill_status, dead: bill.dead, latestStatusText, finalVeto: bill.final_veto, confereesNamed: bill.conferees_named })
    : null;
  const billContacts = contacts?.filter((c) => c.billId === bill.id) ?? [];
  const contactCovered = !!contactStage && coversCurrentStage(billContacts, contactStage, bill.latest_update?.date);
  const contact = !!contactStage && contacts !== null && !contactCovered;

  const teamDone = testimony && teamTestified && testimonyState !== 'draft';
  const action = testimony ? 'testimony' : contact ? 'contact' : null;
  const contactSoon = needsHearingBy && deadlineDaysAway !== null && deadlineDaysAway <= DUE_SOON_DAYS;
  return {
    nextDeadline, deadlineDaysAway, needsHearingBy,
    testimonyDeadline, hearingAt, recommended, testimonyOpen,
    contactStage, billContacts, contactCovered,
    action, testimony, contact, teamDone,
    soon: action === 'testimony' ? !!testimonyDeadline?.urgent && !teamDone : action === 'contact' && contactSoon,
  };
}
