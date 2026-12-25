'use client';

import * as DialogPrimitive from '@radix-ui/react-dialog';
import { ArrowLeft, X } from 'lucide-react';
import { BillBadges } from '@/components/bills/bill-badges';
import { Bone, Bones } from '@/components/ui/bone';
import { spacedNumber, billTone, TONE_CLASS, type LeadSentence } from '@/lib/bills/bill-status-line';
import { cn, formatBillHeadline } from '@/lib/core/utils';
import type { Bill } from '@/types/legislation';
import { LINK } from './parts';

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
          'grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 px-4 pb-4 md:gap-x-6 md:p-6',
          backTo ? 'pt-4' : 'pt-7',
          tone ? tone.bg : 'bg-paper',
        )}
      >
        {bill && tone ? (
          <>
            <div className="min-w-0">
              <p data-bill-tour="number" className="docket w-fit text-[15px] leading-5">{spacedNumber(bill.bill_number)}</p>
              <DialogPrimitive.Title
                data-bill-tour="title"
                className="mb-2 mt-0.5 w-fit max-w-full font-display text-2xl font-extrabold leading-[30px] tracking-[-0.015em]"
              >
                {formatBillHeadline(bill) ?? bill.bill_title}
              </DialogPrimitive.Title>
            </div>
            <div className="flex items-start gap-3">
              {helpButton}
              <DialogPrimitive.Close
                aria-label="Close"
                className="hidden h-10 w-10 items-center justify-center rounded-md hover:bg-ink/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:flex"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </DialogPrimitive.Close>
            </div>
            <div className="col-span-2">
              <p className="max-w-[75ch] text-[15px] leading-[23px]">
                <b className={cn('font-bold', tone.text)}>{when.lead}</b>
                {when.rest}
              </p>
              <BillBadges
                year={bill.year}
                session
                committeeAssignment={committeeAssignment}
                companion={bill.companion}
                onOpenCompanion={onOpenCompanion}
                className="mt-3"
              />
            </div>
          </>
        ) : (
          <Bones className="col-span-2">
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
