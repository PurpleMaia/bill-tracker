'use client';

import { LeadLine } from '@/components/take-action/lead-line';
import { useCommitteeNames } from '@/hooks/contexts/committee-names-context';
import { committeeFullName } from '@/lib/testimony/committees';
import { HAWAII_TIME_ZONE } from '@/lib/testimony/hearing-schedule';
import { timeLeftLabel, type WriterHearing } from '@/lib/testimony/writer-hearing';

const DAY = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: HAWAII_TIME_ZONE });
const TIME = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: HAWAII_TIME_ZONE });

/** "Friday, Feb 12 at 9:00 AM", in Hawaiʻi time. */
export function hearingWhen(date: Date): string {
  return `${DAY.format(date)} at ${TIME.format(date)}`;
}

/** Who hears the bill and when to send testimony by: the first thing on the writer. */
export function TestimonyHearing({ hearing, billNumber, now }: { hearing: WriterHearing; billNumber: string; now: Date }) {
  const names = useCommitteeNames();
  const name = (code: string | null, fallback: string) => (code ? committeeFullName(code, names) : fallback);

  switch (hearing.kind) {
    case 'scheduled': {
      const soon = hearing.urgent || hearing.late;
      return (
        <LeadLine
          label="Hearing"
          tone={soon ? 'soon' : 'set'}
          title={`${name(hearing.committee, 'The committee')} hears ${billNumber} on ${hearingWhen(hearing.hearingAt)}`}
        >
          {hearing.late ? (
            <><b>Send it now.</b> The 24-hour deadline has passed. Late testimony is accepted, but the committee may not read it in time.</>
          ) : (
            <>Send it by <b>{hearingWhen(hearing.dueAt)}</b>. {timeLeftLabel(hearing.dueAt, now)}.</>
          )}
        </LeadLine>
      );
    }
    case 'timeUnknown':
      return (
        <LeadLine label="Hearing" tone="set" title={`${name(hearing.committee, 'The committee')} has scheduled a hearing`}>
          The time isn’t posted here yet. Send your testimony at least 24 hours before it starts.
        </LeadLine>
      );
    case 'waiting':
      return (
        <LeadLine label="Hearing" tone="quiet" title="No hearing yet">
          You can write now, and send it once {name(hearing.committee, 'a committee')} schedules one.
        </LeadLine>
      );
    case 'earlier':
      return (
        <LeadLine label="Hearing" tone="quiet" title="This was for an earlier hearing">
          The bill is now at {hearing.nowAt}.
        </LeadLine>
      );
    case 'closed':
      return <LeadLine label="Hearing" tone="quiet" title="Testimony is closed">{hearing.reason}.</LeadLine>;
  }
}
