// PURE wording for the bill card on the board: the latest news in a few words,
// who tracks the bill, and time left. The official text stays in the tooltip.
import { scheduledHearing } from '@/lib/bills/bill-status-line';
import { parseReferralLine } from '@/lib/bills/status-lines';
import { formatRelativeDate } from '@/lib/core/utils';
import { HAWAII_TIME_ZONE } from '@/lib/testimony/hearing-schedule';

export interface CardUpdate {
  /** Set in bold: when it happened, or when the hearing is. */
  lead: string;
  rest: string;
}

const RECOMMENDED =
  /^\s*The committees?(?:\(s\))? on ([A-Z]{2,4}(?:\/[A-Z]{2,4})*) recommend(?:\(s\)|s)? that the measure be (passed|deferred)(,? with amendments)?/i;
const HEARD_BY = /heard by (?:the )?([A-Z]{2,4}(?:\/[A-Z]{2,4})*|Conference Committee)\b/;

function sameCommittees(a: string, b: string | null | undefined): boolean {
  const key = (s: string) => s.replace(/\s+/g, '').toUpperCase();
  return !!b && key(a) === key(b);
}

/** A scraped status line without its filing details. Text it doesn't know is left as it is. */
export function shortStatusText(text: string, committeeAssignment?: string | null): string {
  const referral = parseReferralLine(text);
  if (referral) {
    // The card lists the bill's committees already.
    if (sameCommittees(referral.assignment, committeeAssignment)) {
      return referral.reReferral ? 'Sent to new committees' : 'Sent to committee';
    }
    return `${referral.reReferral ? 'Sent again' : 'Sent'} to ${referral.assignment}`;
  }
  const vote = RECOMMENDED.exec(text);
  if (vote) {
    if (/deferred/i.test(vote[2])) return `Deferred by ${vote[1]}`;
    return `Passed by ${vote[1]}${vote[3] ? ' with amendments' : ''}`;
  }
  if (/^\s*Introduced and Pass(ed)? First Reading\.?\s*$/i.test(text)) return 'Introduced';
  return text.replace(/\s*\(Stand\. Com\. Rep\. No\. [^)]*\)/gi, '').trim();
}

/** The card's one line of news: the hearing if one is set, or else the last thing that happened. */
export function cardUpdate(
  latest: { statustext: string; date: string },
  bill: { status: string | null | undefined; committeeAssignment?: string | null },
  now: Date,
): CardUpdate {
  const hearing = scheduledHearing(bill.status, latest.statustext);
  if (hearing) {
    const upcoming = hearing > now;
    const at = new Intl.DateTimeFormat('en-US', {
      timeZone: HAWAII_TIME_ZONE,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      ...(upcoming ? { hour: 'numeric', minute: '2-digit' } : {}),
    }).format(hearing);
    const by = HEARD_BY.exec(latest.statustext)?.[1];
    return {
      lead: `${upcoming ? 'Hearing' : 'Heard'} ${at}`,
      rest: by ? (by === 'Conference Committee' ? 'in conference' : `by ${by}`) : '',
    };
  }
  return {
    lead: formatRelativeDate(latest.date, now),
    rest: `· ${shortStatusText(latest.statustext, bill.committeeAssignment)}`,
  };
}

/** "due in 8d" → "due in 8 days": there is room for the word on a card's button. */
export function spellOutCountdown(label: string): string {
  return label.replace(/(\d+)([dh])$/, (_, n: string, unit: string) => {
    const word = unit === 'd' ? 'day' : 'hour';
    return `${n} ${word}${n === '1' ? '' : 's'}`;
  });
}

/** Time left before a deadline: days while it is close, the date while it is far. */
export function deadlineShort(date: string, daysAway: number): string {
  if (daysAway <= 0) return 'by today';
  if (daysAway <= 14) return `${daysAway} day${daysAway === 1 ? '' : 's'} left`;
  return `by ${new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
}

/** Who else tracks the bill, in a few words. Null when it is only the viewer (or no one). */
export function trackerLabel(
  trackers: readonly { id: string; username: string | null; email: string | null }[],
  count: number,
  viewerId: string | null | undefined,
): string | null {
  if (count > 1) return `Tracked by ${count}`;
  const only = trackers[0];
  if (count < 1 || !only || only.id === viewerId) return null;
  return only.username ? `Tracked by ${only.username}` : 'Tracked by 1';
}

