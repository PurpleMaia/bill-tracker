// PURE: the numbered "What to do" list in the bill details dialog. Which steps
// apply is decided by deriveBriefingFacts (one set of rules for the briefing and
// this list); this file only orders them and words each as a title plus the one
// fact that makes it worth doing.
import type { BillCompanion } from '@/types/legislation';
import type { BriefingFacts } from '@/lib/bills/bill-briefing-facts';
import { isAwaitingHearing } from '@/lib/bills/kanban-columns';
import { hasLiveCompanion } from '@/lib/bills/companions';
import { spacedNumber } from '@/lib/bills/bill-status-line';
import type { TestimonyPosition } from '@/types/testimony';
import { testimonyButtonLabel } from '@/lib/bills/next-step';
import { formatNames } from '@/lib/bills/team-activity';
import { contactAsk, contactSide } from '@/lib/legislators/contact-ask';
import type { ContactStage } from '@/lib/legislators/contact-stage';
import { HAWAII_TIME_ZONE } from '@/lib/testimony/hearing-schedule';

export interface TodoItem {
  kind: 'testimony' | 'compare' | 'contact' | 'companion';
  title: string;
  detail: string | null;
  /** The detail is a deadline, so it is set in the deadline colour. */
  due?: boolean;
  /** Due within two days: the only thing the filled button is for. */
  soon?: boolean;
  /** What the button says, when it isn't the usual thing. */
  label?: string;
  /** Nothing waits on it, so it never leads the list. */
  quiet?: boolean;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const DUE_SOON_DAYS = 2;

/** Writing before a hearing is set. "Start early" is what it is called everywhere. */
export const START_EARLY: TodoItem = {
  kind: 'testimony',
  title: 'Get your testimony ready',
  detail: 'You can send it once a hearing is set',
  label: 'Start early',
};

const CONTACT_DETAIL: Record<ContactStage, string> = {
  hearing: 'Without a hearing, the bill stops here',
  conference: 'They are settling one final version of the bill',
  governor: 'It passed the Legislature, and the Governor decides what happens next',
  intentToVeto: 'It’s on the list of bills the Governor may veto',
  override: 'Overriding a veto takes a two-thirds vote in each chamber',
};

/** "Due Thursday, Feb 11 at 9:00 AM, 24 hours from now" — testimony closes a day before the hearing. */
export function testimonyDueLine(hearingAt: Date, now: Date): string {
  const due = new Date(hearingAt.getTime() - DAY_MS);
  const when = (at: Date) => {
    const day = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: HAWAII_TIME_ZONE }).format(at);
    const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: HAWAII_TIME_ZONE }).format(at);
    return `${day} at ${time}`;
  };
  const left = due.getTime() - now.getTime();
  if (left <= 0) return `Late, so send it now. The hearing is ${when(hearingAt)}`;
  const hours = Math.ceil(left / (60 * 60 * 1000));
  const away = hours <= 48 ? `${hours} hour${hours === 1 ? '' : 's'}` : `${Math.ceil(hours / 24)} days`;
  return `Due ${when(due)}, ${away} from now`;
}

export function deriveWhatToDo(input: {
  facts: Pick<BriefingFacts, 'nextSteps' | 'testimony' | 'atConference' | 'governorStage'>;
  status: string | null | undefined;
  dead: boolean;
  companion?: BillCompanion | null;
  /** The companion is already on the user's board. */
  companionTracked?: boolean;
  /** Plain name of the newest draft ("House Draft 1"). */
  latestDraftName: string | null;
  hearingAt: Date | null;
  /** Where the viewer stands, once they have said. */
  position?: TestimonyPosition | null;
  /** Days until the bill fails without a hearing. */
  deadlineDaysAway?: number | null;
  now: Date;
}): TodoItem[] {
  const { facts, status, dead, companion, companionTracked, latestDraftName, hearingAt, position, deadlineDaysAway, now } = input;
  const items: TodoItem[] = [];

  if (companion && hasLiveCompanion({ dead, companion })) {
    const number = spacedNumber(companion.bill_number);
    items.push({
      kind: 'companion',
      title: companion.enacted ? `Read ${number} instead` : `Follow ${number} instead`,
      detail: companion.enacted
        ? 'The companion bill became law'
        : companionTracked
          ? 'You already track it, and it is still moving'
          : 'The companion bill is still moving',
    });
  }

  for (const step of facts.nextSteps) {
    if (step.action === 'testimony') {
      items.push(
        !facts.testimony.urgent
          ? START_EARLY
          : {
              kind: 'testimony',
              title: 'Testimony is open',
              detail: hearingAt ? testimonyDueLine(hearingAt, now) : 'It is due 24 hours before the hearing',
              due: true,
              soon: !!hearingAt && hearingAt.getTime() - DAY_MS - now.getTime() <= DUE_SOON_DAYS * DAY_MS,
            },
      );
    } else if (step.action === 'diff') {
      items.push({
        kind: 'compare',
        title: latestDraftName ? `See what changed in ${latestDraftName}` : 'See what changed in the latest draft',
        detail: dead
          ? 'The last draft before it stopped'
          : facts.testimony.open
            ? 'Useful before you write'
            : 'The newest draft, compared with the one before',
      });
    } else if (step.action === 'contact') {
      const stage: ContactStage =
        facts.governorStage === 'vetoed' ? 'override'
          : facts.governorStage === 'intentToVeto' ? 'intentToVeto'
            : facts.governorStage ? 'governor'
              : facts.atConference ? 'conference' : 'hearing';
      const side = contactSide(position, stage);
      if (stage === 'hearing' && facts.testimony.urgent && !isAwaitingHearing(status)) {
        // The hearing is set, so there is none to ask for.
        items.push({ kind: 'contact', title: 'Tell the committee chairs where you stand', detail: 'A call or email before the hearing' });
      } else {
        items.push({
          kind: 'contact',
          title: contactAsk(stage, side),
          detail: CONTACT_DETAIL[stage],
          soon: isAwaitingHearing(status) && deadlineDaysAway != null && deadlineDaysAway <= DUE_SOON_DAYS,
        });
      }
    }
    // 'reports' is not a step of its own: the latest report sits right below the list.
  }

  // While a bill waits for a hearing, asking for one is what moves it.
  if (isAwaitingHearing(status)) {
    items.sort((a, b) => Number(b.kind === 'contact') - Number(a.kind === 'contact'));
  }
  return items;
}

/** Says what you and your team have already written, and puts testimony last once it is in. */
export function withTestimonyProgress(
  todo: readonly TodoItem[],
  { mine, team }: {
    /** The viewer's own, for the current hearing. */
    mine?: 'draft' | 'submitted';
    /** Teammates who sent theirs. */
    team: readonly string[];
  },
): TodoItem[] {
  const teamDone = mine === undefined && team.length > 0;
  const items = todo.map((item): TodoItem => {
    if (item.kind !== 'testimony') return item;
    if (mine === 'submitted') return { kind: 'testimony', title: 'You testified', detail: 'It is marked as submitted', label: 'Read it', quiet: true };
    if (mine === 'draft') return { ...item, label: testimonyButtonLabel({ state: mine, teamDone }) };
    if (!teamDone) return item;
    return {
      kind: 'testimony',
      title: `${formatNames(team, 2)} testified for your team`,
      detail: 'You can still add your own',
      label: testimonyButtonLabel({ teamDone }),
      quiet: true,
    };
  });
  return items.sort((a, b) => Number(a.quiet ?? false) - Number(b.quiet ?? false));
}
