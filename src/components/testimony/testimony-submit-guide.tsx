'use client';

import { useState } from 'react';
import type { BillDetails } from '@/types/legislation';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { data } from '@/lib/data-client';
import { invalidateTestimonies } from '@/hooks/use-testimonies';
import { toast } from '@/hooks/use-toast';
import { ArrowLeft, Check, CheckCircle2, ExternalLink, FileText, Loader2, SquareKanban, TriangleAlert } from 'lucide-react';
import { TESTIMONY_HREF } from '@/lib/take-action/routes';
import { NewTabHint } from '@/components/ui/new-tab-hint';
import { toPublicCapitolUrl } from '@/lib/core/capitol-url';

interface TestimonySubmitGuideProps {
  bill: BillDetails;
  /** The testimony (hearing round) being marked submitted; null until its first save lands. */
  testimonyId: string | null;
  /** Whether the user already marked this testimony as submitted. */
  submitted: boolean;
  /** The active org, so an org admin can mark a teammate's testimony submitted. */
  tenantId?: string | null;
  /** Whose testimony this is when it isn't the caller's ("Kai's"); null for their own. */
  ownerLabel?: string | null;
  onMarkSubmitted: () => void;
  onBack: () => void;
  /** Where the final "done" button returns to — '/' (board) unless the user came from /testimonies. */
  doneHref?: string;
}

const STEPS: Array<{ title: string; body: string }> = [
  {
    title: 'Login to the Hawaii State Legislature website',
    body: 'Go to capitol.hawaii.gov and click "Log In" (top right). If you don\'t have an account yet, register with your email — it\'s free and takes a minute.',
  },
  {
    title: 'Find this measure',
    body: 'Use the link below to open this bill\'s measure page, or search for the bill number on the site.',
  },
  {
    title: 'Wait for a hearing notice',
    body: 'Testimony can only be submitted once a committee schedules a hearing. When one is scheduled, a "Submit Testimony" option appears for the measure. Check the Status Updates panel here for hearing notices or wait for a notification email.',
  },
  {
    title: 'Submit your testimony', 
    body: 'On their Submit Testimony form, select the measure and hearing, indicate your position (support/oppose/comments) and whether you will testify in person, remotely, or written-only, then upload the PDF or DOCX file you downloaded or paste your text in their text box.',
  },
  {
    title: 'Beat the deadline',
    body: 'Submit at least 24 hours before the hearing start time. Late testimony is still accepted but may not be considered by the committee before the hearing.',
  },
];

export function TestimonySubmitGuide({
  bill,
  testimonyId,
  submitted,
  tenantId = null,
  ownerLabel = null,
  onMarkSubmitted,
  onBack,
  doneHref = '/',
}: TestimonySubmitGuideProps) {
  const router = useRouter();
  const [marking, setMarking] = useState(false);
  const fromTestimonies = doneHref === TESTIMONY_HREF;

  const handleMarkSubmitted = async () => {
    if (!testimonyId) return;
    setMarking(true);
    try {
      await data.testimony.markSubmittedById(testimonyId, tenantId);
      invalidateTestimonies();
      onMarkSubmitted();
      toast({
        title: 'Testimony submitted',
        description: `Marked ${ownerLabel ?? 'your'} ${bill.bill_number} testimony as submitted.`,
      });
    } catch {
      toast({ title: 'Error', description: 'Could not mark the testimony as submitted.', variant: 'destructive' });
    } finally {
      setMarking(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* The one thing users must not miss: this app never submits on their behalf. */}
      {!submitted && (
        <div className="flex gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 dark:border-amber-500/40 dark:bg-amber-500/10">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold">Your testimony has not been sent yet</p>
            <p className="text-sm text-muted-foreground">
              The Hawaiʻi Bill Tracker cannot submit testimony for you. It only reaches the committee once you submit it yourself on
              capitol.hawaii.gov, following the steps below.
            </p>
          </div>
        </div>
      )}

      <div className="rounded-lg border bg-card p-5">
        <h2 className="mb-4 text-sm font-semibold">
          How to submit your {bill.bill_number} testimony on capitol.hawaii.gov
        </h2>
        <ol className="space-y-4">
          {STEPS.map((step, index) => (
            <li key={index} className="flex gap-3">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div>
                <p className="text-sm font-medium">
                  {index + 1}. {step.title}
                </p>
                <p className="text-sm text-muted-foreground">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-5 flex flex-wrap gap-2">
          {bill.bill_url && (
            <Button asChild variant="outline" size="sm">
              <a href={toPublicCapitolUrl(bill.bill_url)} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                Open {bill.bill_number} on capitol.hawaii.gov
                <NewTabHint />
              </a>
            </Button>
          )}
          <Button asChild variant="outline" size="sm">
            <a href="https://www.capitol.hawaii.gov/submittestimony.aspx" target="_blank" rel="noopener noreferrer">
              <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
              Go to Submit Testimony
              <NewTabHint />
            </a>
          </Button>
        </div>

        {/* Done submitting on the capitol site? Record it so the board shows progress. */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 p-3">
          <p className="text-sm text-muted-foreground">
            {submitted
              ? `Your ${bill.bill_number} testimony is marked as submitted.`
              : 'Finished submitting on the capitol website? Mark it here to keep track. This does not send anything.'}
          </p>
          {submitted ? (
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-green-700">
              <Check className="h-4 w-4" />
              Submitted
            </span>
          ) : (
            <Button size="sm" onClick={handleMarkSubmitted} disabled={marking || !testimonyId}>
              {marking ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Check className="mr-1.5 h-3.5 w-3.5" />}
              I submitted it on the Capitol site
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="outline" onClick={onBack}>
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          Back: Review
        </Button>
        <Button onClick={() => router.push(doneHref)}>
          {fromTestimonies ? (
            <FileText className="mr-1.5 h-4 w-4" />
          ) : (
            <SquareKanban className="mr-1.5 h-4 w-4" />
          )}
          {fromTestimonies ? 'Back to Take Action' : 'Back to Kanban Board'}
        </Button>
      </div>
    </div>
  );
}
