'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/core/utils';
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
        <Line
          tone={soon ? 'soon' : 'set'}
          title={`${name(hearing.committee, 'The committee')} hears ${billNumber} on ${hearingWhen(hearing.hearingAt)}`}
        >
          {hearing.late ? (
            <><b>Send it now.</b> The 24-hour deadline has passed. Late testimony is accepted, but the committee may not read it in time.</>
          ) : (
            <>Send it by <b>{hearingWhen(hearing.dueAt)}</b>. {timeLeftLabel(hearing.dueAt, now)}.</>
          )}
        </Line>
      );
    }
    case 'timeUnknown':
      return (
        <Line tone="set" title={`${name(hearing.committee, 'The committee')} has scheduled a hearing`}>
          The time isn’t posted here yet. Send your testimony at least 24 hours before it starts.
        </Line>
      );
    case 'waiting':
      return (
        <Line tone="quiet" title="No hearing yet">
          You can write now, and send it once {name(hearing.committee, 'a committee')} schedules one.
        </Line>
      );
    case 'earlier':
      return (
        <Line tone="quiet" title="This was for an earlier hearing">
          The bill is now at {hearing.nowAt}.
        </Line>
      );
    case 'closed':
      return <Line tone="quiet" title="Testimony is closed">{hearing.reason}.</Line>;
  }
}

function Line({ tone, title, children }: { tone: 'soon' | 'set' | 'quiet'; title: string; children: ReactNode }) {
  return (
    <section
      aria-label="Hearing"
      className={cn(
        'rounded-xl px-4 py-3',
        tone === 'soon' ? 'bg-alaea-100' : tone === 'set' ? 'bg-ochre-soft' : 'bg-paper-sunk',
      )}
    >
      <h2 className="text-base font-bold leading-snug">{title}</h2>
      <p className="mt-0.5 text-sm leading-relaxed">{children}</p>
    </section>
  );
}
