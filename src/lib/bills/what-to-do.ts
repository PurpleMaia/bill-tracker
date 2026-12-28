// PURE: the numbered "What to do" list in the bill details dialog. Which steps
// apply is decided by deriveBriefingFacts (one set of rules for the briefing and
// this list); this file only orders them and words each as a title plus the one
// fact that makes it worth doing.
import type { BillCompanion } from '@/types/legislation';
import type { BriefingFacts, BriefingStep } from '@/lib/bills/bill-briefing-facts';
import { isAwaitingHearing } from '@/lib/bills/kanban-columns';
import { hasLiveCompanion } from '@/lib/bills/companions';
import { spacedNumber } from '@/lib/bills/bill-status-line';
import { testimonyButtonLabel } from '@/lib/bills/next-step';
import { formatNames } from '@/lib/bills/team-activity';
import { HAWAII_TIME_ZONE } from '@/lib/testimony/hearing-schedule';

export interface TodoItem {
  kind: 'testimony' | 'compare' | 'contact' | 'companion';
  title: string;
  detail: string | null;
  /** The detail is a deadline, so it is set in the deadline colour. */
  due?: boolean;
  links?: BriefingStep['links'];
  /** What the button says, when it isn't the usual thing. */
  label?: string;
  /** Nothing waits on it, so it never leads the list. */
  quiet?: boolean;
}

const DAY_MS = 24 * 60 * 60 * 1000;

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
  facts: Pick<BriefingFacts, 'nextSteps' | 'testimony' | 'atConference'>;
  status: string | null | undefined;
  dead: boolean;
  companion?: BillCompanion | null;
  /** The companion is already on the user's board. */
  companionTracked?: boolean;
  /** Plain name of the newest draft ("House Draft 1"). */
  latestDraftName: string | null;
  hearingAt: Date | null;
  now: Date;
}): TodoItem[] {
  const { facts, status, dead, companion, companionTracked, latestDraftName, hearingAt, now } = input;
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
        hearingAt && facts.testimony.urgent
          ? { kind: 'testimony', title: 'Testimony is open', detail: testimonyDueLine(hearingAt, now), due: true }
          : facts.testimony.urgent
            ? { kind: 'testimony', title: 'Testimony is open', detail: 'It is due 24 hours before the hearing', due: true }
            : { kind: 'testimony', title: 'Get your testimony ready', detail: 'You can send it once a hearing is set' },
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
      if (step.links) {
        items.push({ kind: 'contact', title: 'Tell the Governor where you stand', detail: null, links: step.links });
      } else if (/override/i.test(step.text)) {
        items.push({ kind: 'contact', title: 'Ask your legislators to override the veto', detail: 'It takes a two-thirds vote in each chamber' });
      } else if (facts.atConference) {
        items.push({ kind: 'contact', title: 'Ask the conferees to agree', detail: 'They are settling one final version of the bill' });
      } else if (isAwaitingHearing(status) || !facts.testimony.urgent) {
        items.push({ kind: 'contact', title: 'Ask the committee chairs for a hearing', detail: 'Without one, the bill stops here' });
      } else {
        items.push({ kind: 'contact', title: 'Tell the committee chairs where you stand', detail: 'A call or email before the hearing' });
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
