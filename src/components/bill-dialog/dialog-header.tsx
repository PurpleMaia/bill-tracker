'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { ArrowLeft, X } from 'lucide-react';
import { BillBadges } from '@/components/bills/bill-badges';
import { Bone, Bones } from '@/components/ui/bone';
import { spacedNumber, billTone, TONE_CLASS, type LeadSentence } from '@/lib/bills/bill-status-line';
import { cn, formatBillHeadline } from '@/lib/core/utils';
import type { Bill } from '@/types/legislation';
import { LINK } from './parts';

/** Longer than this, a title is a paragraph: it is set a size smaller. */
const LONG_TITLE = 80;

/** Two lines at most, so a title never pushes the bill itself off the screen; the rest is a tap away. */
function BillTitle({ title }: { title: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const [full, setFull] = useState(false);
  const [cut, setCut] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    // Open, nothing is cut off, but the way to close it must stay.
    if (!el || full) return;
    const measure = () => setCut(el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [full, title]);

  return (
    <div className="mb-1.5 mt-0.5">
      <DialogPrimitive.Title
        ref={ref}
        data-bill-tour="title"
        className={cn(
          'w-fit break-words font-display font-extrabold tracking-[-0.01em]',
          title.length > LONG_TITLE ? 'max-w-[90ch] text-[15px] leading-5 md:text-base md:leading-[22px]' : 'max-w-[60ch] text-lg leading-6',
          !full && 'line-clamp-2',
        )}
      >
        {title}
      </DialogPrimitive.Title>
      {cut && (
        <button type="button" aria-expanded={full} onClick={() => setFull(!full)} className={cn(LINK, 'mt-0.5 text-sm')}>
          {full ? 'Show less' : 'Show full title'}
        </button>
      )}
    </div>
  );
}

/** The back row and the tinted block: which bill this is and what is happening to it. */
export function DialogHeader({
  bill,
  when,
  committeeAssignment,
  helpButton,
  backTo,
  onBack,
  onOpenCompanion,
}: {
  /** Null while a bill opened from a link is still loading. */
  bill: Bill | null;
  when: LeadSentence;
  committeeAssignment: string | null | undefined;
  helpButton: React.ReactNode;
  /** Number of the bill whose Companion badge led here. */
  backTo: string | null;
  onBack: () => void;
  onOpenCompanion: () => void;
}) {
  const tone = bill && TONE_CLASS[billTone({ status: bill.current_bill_status, dead: bill.dead, companion: bill.companion }, bill.latest_update?.statustext)];
  return (
    <>
      {backTo && (
        <p className="border-b border-rule px-4 pb-3 pt-7 text-sm md:px-6 md:pt-3">
          <button type="button" onClick={onBack} className={cn(LINK, 'inline-flex items-center gap-1.5')}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to {spacedNumber(backTo)}
          </button>
        </p>
      )}
      <header
        className={cn(
          'grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 px-4 pb-3 md:grid-cols-[minmax(0,1fr)_auto_40px] md:px-6 md:py-4',
          backTo ? 'pt-4' : 'pt-7',
          tone ? tone.bg : 'bg-paper',
        )}
      >
        {bill && tone ? (
          <>
            <div className="min-w-0 md:col-span-2">
              <p data-bill-tour="number" className="docket w-fit text-[15px] leading-5">{spacedNumber(bill.bill_number)}</p>
              <BillTitle key={bill.id} title={formatBillHeadline(bill) ?? bill.bill_title} />
            </div>
            <DialogPrimitive.Close
              aria-label="Close"
              className="-mr-2.5 -mt-2 hidden h-10 w-10 items-center justify-center justify-self-end rounded-md hover:bg-ink/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:flex"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </DialogPrimitive.Close>
            {/* Beside the title on a phone; at the end of the badge row on a laptop. */}
            <div className="flex items-start md:col-span-2 md:col-start-2 md:row-start-3 md:mt-2 md:justify-end">{helpButton}</div>
            <p className="col-span-full text-[15px] leading-[23px] md:row-start-2">
              <b className={cn('font-bold', tone.text)}>{when.lead}</b>
              {when.rest}
            </p>
            <BillBadges
              year={bill.year}
              session
              committeeAssignment={committeeAssignment}
              companion={bill.companion}
              onOpenCompanion={onOpenCompanion}
              className="col-span-full mt-2 md:col-span-1 md:col-start-1 md:row-start-3"
            />
          </>
        ) : (
          <Bones className="col-span-full">
            <Bone className="my-1 h-3 w-20" />
            <Bone className="mb-3 mt-2 h-5 w-56 max-w-full" />
            <Bone className="my-1.5 h-3 w-80 max-w-full" />
            <Bone className="mt-3 h-6 w-28" />
          </Bones>
        )}
      </header>
    </>
  );
}
