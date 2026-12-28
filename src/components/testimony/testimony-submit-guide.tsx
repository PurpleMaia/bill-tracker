'use client';

import { useState } from 'react';
import type { BillDetails } from '@/types/legislation';
import type { TestimonyPosition } from '@/types/testimony';
import { Button } from '@/components/ui/button';
import { NewTabHint } from '@/components/ui/new-tab-hint';
import { toPublicCapitolUrl } from '@/lib/core/capitol-url';
import type { WriterHearing } from '@/lib/testimony/writer-hearing';
import { hearingWhen } from './testimony-hearing';
import { ExternalLink } from 'lucide-react';

const SUBMIT_URL = 'https://www.capitol.hawaii.gov/submittestimony.aspx';

interface TestimonySubmitGuideProps {
  bill: BillDetails;
  hearing: WriterHearing;
  position: TestimonyPosition | null;
  /** Whose testimony this is when it isn't the caller's ("Kai’s"); null for their own. */
  ownerLabel?: string | null;
  /** False until the first save lands: there is nothing to mark yet. */
  canMark: boolean;
  onMarkSubmitted: () => Promise<void>;
}

/** The last step: sending happens on the Capitol site, then gets recorded here. */
export function TestimonySubmitGuide({ bill, hearing, position, ownerLabel = null, canMark, onMarkSubmitted }: TestimonySubmitGuideProps) {
  const [marking, setMarking] = useState(false);
  const open = hearing.kind === 'scheduled' || hearing.kind === 'timeUnknown';
  const urgent = hearing.kind === 'scheduled' && (hearing.urgent || hearing.late);

  const steps = [
    <>Log in, or register. It’s free.</>,
    <>
      Pick <b>{bill.bill_number}</b>
      {hearing.kind === 'scheduled' ? <> and the hearing on <b>{hearingWhen(hearing.hearingAt)}</b></> : <> and its hearing</>}.
    </>,
    <>
      Choose <b>{position === 'oppose' ? 'Oppose' : position === 'comments' ? 'Comments' : 'Support'}</b>, and whether you’ll speak in person, by video, or in writing only.
    </>,
    <>Paste your text, or upload the PDF or document from Review.</>,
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
                <span>{step}</span>
              </li>
            ))}
          </ol>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          {open && (
            <Button asChild variant={urgent ? 'act' : 'default'} size="lg" className="w-full sm:w-auto">
              <a href={SUBMIT_URL} target="_blank" rel="noopener noreferrer">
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

      <section className="flex flex-col gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-bold">{ownerLabel ? `Has ${ownerLabel} been sent?` : 'Already sent it?'}</h3>
          <p className="text-sm text-muted-foreground">Mark it here to keep track. This doesn’t send anything.</p>
        </div>
        <Button
          variant="outline"
          disabled={marking || !canMark}
          onClick={async () => {
            setMarking(true);
            try {
              await onMarkSubmitted();
            } finally {
              setMarking(false);
            }
          }}
        >
          {marking ? 'Saving…' : 'Mark as submitted'}
        </Button>
      </section>
    </div>
  );
}
