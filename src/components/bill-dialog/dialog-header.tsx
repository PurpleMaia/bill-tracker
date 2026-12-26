'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { ArrowLeft, X } from 'lucide-react';
import { BillBadges } from '@/components/bills/bill-badges';
import { Bone, Bones, BoneText } from '@/components/ui/bone';
import { spacedNumber, billTone, TONE_CLASS, type LeadSentence } from '@/lib/bills/bill-status-line';
import { plainNumber } from '@/lib/bills/companions';
import { currentDraftHint } from '@/lib/versions/bill-versions';
import { APPEAR } from '@/lib/core/motion';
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
  loading,
  committeeAssignment,
  helpButton,
  backTo,
  onBack,
  onOpenCompanion,
  drafts,
}: {
  /** Null while a bill opened from a link is still loading. */
  bill: Bill | null;
  when: LeadSentence;
  /** The bill's details are on their way: they say why it stopped, or its Act number. */
  loading: boolean;
  committeeAssignment: string | null | undefined;
  helpButton: React.ReactNode;
  /** Number of the bill whose Companion badge led here. */
  backTo: string | null;
  onBack: () => void;
  onOpenCompanion: () => void;
  /** The drafts naming its current text ("HD1 SD2"), as on its card. */
  drafts: string;
}) {
  const tone = bill && TONE_CLASS[billTone({ status: bill.current_bill_status, dead: bill.dead, companion: bill.companion })];
  // Everything else the line says is known from the list and shows at once.
  const settles = tone === TONE_CLASS.failed || tone === TONE_CLASS.vetoed || tone === TONE_CLASS.law;
  const unsure = loading && settles ? when.rest.replace(/^[.\s]+/, '') || (tone === TONE_CLASS.law ? 'as Act 000' : '') : '';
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
          'grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 px-4 pb-3 md:gap-x-6 md:px-6 md:py-4',
          backTo ? 'pt-4' : 'pt-7',
          tone ? tone.bg : 'bg-paper',
        )}
      >
        {bill && tone ? (
          <>
            <div className="min-w-0">
              <p data-bill-tour="number" className="docket w-fit text-[15px] leading-5">
                {plainNumber(bill.bill_number)}
                {drafts && <span title={currentDraftHint(drafts)} className="ml-1.5 text-[13px]">{drafts}</span>}
              </p>
              <BillTitle key={bill.id} title={formatBillHeadline(bill) ?? bill.bill_title} />
            </div>
            <div className="flex items-start md:-mr-2.5 md:-mt-2 md:h-10 md:items-center md:gap-2">
              {helpButton}
              <DialogPrimitive.Close
                aria-label="Close"
                className="hidden h-10 w-10 items-center justify-center rounded-md hover:bg-ink/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:flex"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </DialogPrimitive.Close>
            </div>
            <p aria-busy={!!unsure || undefined} className="col-span-full text-[15px] leading-[23px]">
              <b className={cn('font-bold', tone.text)}>{when.lead}</b>
              {unsure ? (
                <> <BoneText key="bone">{unsure}</BoneText></>
              ) : (
                <span key="rest" className={cn(settles && APPEAR)}>{when.rest}</span>
              )}
            </p>
            <BillBadges
              year={bill.year}
              session
              committeeAssignment={committeeAssignment}
              companion={bill.companion}
              onOpenCompanion={onOpenCompanion}
              className="col-span-full mt-2"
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
