'use client';

import { useEffect, useRef, useState } from 'react';
import type { BillDetails } from '@/types/legislation';
import type { TestimonyPosition } from '@/types/testimony';
import { Button } from '@/components/ui/button';
import { NewTabHint } from '@/components/ui/new-tab-hint';
import { toPublicCapitolUrl } from '@/lib/core/capitol-url';
import type { WriterHearing } from '@/lib/testimony/writer-hearing';
import { hearingWhen } from './testimony-hearing';
import { TestimonyExportButtons } from './testimony-export-buttons';
import { ExternalLink } from 'lucide-react';
import type { TestimonyMeta } from '@/lib/testimony-export/blocks';
import { APPEAR } from '@/lib/core/motion';
import { cn } from '@/lib/core/utils';

const SUBMIT_URL = 'https://www.capitol.hawaii.gov/submittestimony.aspx';

interface TestimonySubmitGuideProps {
  bill: BillDetails;
  hearing: WriterHearing;
  position: TestimonyPosition | null;
  /** The testimony itself, to copy or save from here. */
  meta: TestimonyMeta;
  contentJson: unknown;
  /** Whose testimony this is when it isn't the caller's ("Kai’s"); null for their own. */
  ownerLabel?: string | null;
  /** An organization can read it, so marking it tells them too. */
  shared: boolean;
  /** False until the first save lands: there is nothing to mark yet. */
  canMark: boolean;
  onMarkSubmitted: () => Promise<void>;
}

/** The last step: sending happens on the Capitol site, then gets recorded here. */
export function TestimonySubmitGuide({ bill, hearing, position, meta, contentJson, ownerLabel = null, shared, canMark, onMarkSubmitted }: TestimonySubmitGuideProps) {
  const [marking, setMarking] = useState(false);
  // They have been to the form, so ask whether it went out rather than hope they remember.
  const [asking, setAsking] = useState(false);
  const askRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (asking) askRef.current?.scrollIntoView({ block: 'nearest' });
  }, [asking]);
  const open = hearing.kind === 'scheduled' || hearing.kind === 'timeUnknown';
  const urgent = hearing.kind === 'scheduled' && (hearing.urgent || hearing.late);

  const mark = async () => {
    setMarking(true);
    try {
      await onMarkSubmitted();
    } finally {
      setMarking(false);
    }
  };

  const steps = [
    <>
      Copy your text, or save it as a file.
      <div className="mt-2.5"><TestimonyExportButtons meta={meta} contentJson={contentJson} /></div>
    </>,
    <>Open the form, then log in or register. It’s free.</>,
    <>
      Pick <b>{bill.bill_number}</b>
      {hearing.kind === 'scheduled' ? <> and the hearing on <b>{hearingWhen(hearing.hearingAt)}</b></> : <> and its hearing</>}.
    </>,
    <>
      Choose <b>{position === 'oppose' ? 'Oppose' : position === 'comments' ? 'Comments' : 'Support'}</b>, and whether you’ll speak in person, by video, or in writing only.
    </>,
    <>Paste your text or upload the file, and submit.</>,
  ];

  return (
    <div className="space-y-6">
      <section>
        <h2 className="font-display text-xl font-extrabold tracking-[-0.01em]">
          {open ? 'Send it on the Capitol site' : 'Your testimony is ready to send later'}
        </h2>
        <p className="mt-1 text-base">
          {open
            ? 'We can’t send it for you. It only reaches the committee once you submit it on capitol.hawaii.gov.'
            : hearing.kind === 'waiting'
              ? 'The Capitol site takes testimony once a hearing is scheduled. Until then your draft is saved under Take Action.'
              : 'The Capitol site isn’t taking testimony for this hearing now. Your draft stays saved under Take Action.'}
        </p>

        {open && (
          <ol className="mt-4 space-y-3">
            {steps.map((step, i) => (
              <li key={i} className="flex gap-3 text-base leading-relaxed">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ulu-100 text-sm font-bold text-ulu" aria-hidden="true">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">{step}</div>
              </li>
            ))}
          </ol>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          {open && (
            <Button asChild variant={urgent ? 'act' : 'default'} size="lg" className="w-full sm:w-auto">
              <a href={SUBMIT_URL} target="_blank" rel="noopener noreferrer" onClick={() => setAsking(true)}>
                Open the submission form
                <ExternalLink />
                <NewTabHint />
              </a>
            </Button>
          )}
          {bill.bill_url && (
            <Button asChild variant="link" className="px-0">
              <a href={toPublicCapitolUrl(bill.bill_url)} target="_blank" rel="noopener noreferrer">
                See {bill.bill_number} on the Capitol site
                <NewTabHint />
              </a>
            </Button>
          )}
        </div>
      </section>

      {asking ? (
        <section ref={askRef} aria-live="polite" className={cn('scroll-mb-4 rounded-xl bg-sand p-4', APPEAR)}>
          <h3 className="font-display text-lg font-bold">{ownerLabel ? `Did ${ownerLabel} get sent?` : 'Did you send it?'}</h3>
          <p className="text-base">If you did, mark it so the reminders stop{shared && ' and your team knows it’s covered'}.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button disabled={marking || !canMark} onClick={mark}>{marking ? 'Saving…' : 'Yes, mark as submitted'}</Button>
            <Button variant="outline" disabled={marking} onClick={() => setAsking(false)}>Not yet</Button>
          </div>
        </section>
      ) : (
        <p className="border-t pt-4 text-base">
          {ownerLabel ? `Has ${ownerLabel} been sent?` : 'Already sent it?'}{' '}
          <button type="button" className="font-semibold text-ulu underline decoration-1 underline-offset-[3px] hover:decoration-2 disabled:opacity-60" disabled={marking || !canMark} onClick={mark}>
            {marking ? 'Saving…' : 'Mark as submitted'}
          </button>
        </p>
      )}
    </div>
  );
}
