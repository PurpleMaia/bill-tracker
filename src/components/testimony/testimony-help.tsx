'use client';

import { ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { HelpSteps } from '@/components/take-action/how-it-works';
import type { SessionDeadlines } from '@/lib/bills/dead-bill';
import { SESSION_DEADLINES } from '@/lib/testimony/session-deadlines';
import { NewTabHint } from '@/components/ui/new-tab-hint';
import { todayHawaii } from '@/lib/core/utils';

// Official video by the Hawai'i State Senate: "Participate in the
// Legislative Process" — https://www.youtube.com/watch?v=88kLYLFaCOU
const VIDEO_ID = '88kLYLFaCOU';
const VIDEO_TITLE = 'Participate in the Legislative Process';

const GUIDE_STEPS = [
  { title: 'Watch for a hearing', body: 'Bills you track move to the top of To write once a committee sets one. You can start writing sooner.' },
  { title: 'Write it here', body: 'Your draft saves as you type.' },
  { title: 'Submit it on capitol.hawaii.gov', body: 'You need a free account there. Send it at least 24 hours before the hearing so the committee has time to read it.' },
  { title: 'Mark it as submitted', body: 'Then it moves to Submitted here, and your board shows you testified.' },
];

interface FlatDeadline {
  name: string;
  date: string;
}

function humanize(key: string): string {
  return key
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/** Flattens the session-deadlines JSON into named, sortable entries. */
function flattenDeadlines(deadlines: SessionDeadlines): FlatDeadline[] {
  const flat: FlatDeadline[] = [];
  for (const [key, value] of Object.entries(deadlines.deadlines)) {
    if (typeof value === 'string') {
      flat.push({ name: humanize(key), date: value });
    } else {
      for (const [chamber, date] of Object.entries(value)) {
        flat.push({ name: `${humanize(key)} (${chamber})`, date });
      }
    }
  }
  return flat.sort((a, b) => a.date.localeCompare(b.date));
}

/** The testimony page's "How it works": the steps, the official video, and this session's dates. */
export function TestimonyHelp() {
  const today = todayHawaii();
  const upcoming = flattenDeadlines(SESSION_DEADLINES).filter((d) => d.date >= today).slice(0, 3);

  return (
    <div className="space-y-5">
      <HelpSteps steps={GUIDE_STEPS} />
      <Button asChild variant="outline" className="w-full">
        <a href="https://www.capitol.hawaii.gov/submittestimony.aspx" target="_blank" rel="noopener noreferrer">
          <ExternalLink />
          Open the Capitol’s form
          <NewTabHint />
        </a>
      </Button>

      <section>
        <h3 className="mb-2 text-sm font-bold">Watch how it’s done, from the State Senate</h3>
        <iframe
          className="aspect-video w-full rounded-xl border"
          src={`https://www.youtube-nocookie.com/embed/${VIDEO_ID}`}
          title={VIDEO_TITLE}
          loading="lazy"
          allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </section>

      {/* Between sessions there are no dates to show. */}
      {upcoming.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm font-bold">Next dates in the {SESSION_DEADLINES.session} session</h3>
          <ul className="space-y-1.5 text-sm">
            {upcoming.map((deadline) => (
              <li key={`${deadline.name}-${deadline.date}`} className="flex justify-between gap-3">
                <span>{deadline.name}</span>
                <span className="shrink-0 font-semibold">
                  {new Date(`${deadline.date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
