'use client';

import React, { useState } from 'react';
import { ArrowRightLeft, ExternalLink, Info, Loader2, Plus } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/core/utils';
import { COMPANION_EXPLAINER, companionHeadline, hasLiveCompanion } from '@/lib/bills/companions';
import { stageLabel } from '@/lib/bills/stage-labels';
import type { Bill, BillCompanion } from '@/types/legislation';

/** "SB1443" → "SB 1443". */
export function spacedBillNumber(n: string): string {
  return n.replace(/^([A-Z]+)(\d)/i, '$1 $2');
}

/**
 * The "companion" note shared by both popovers: what a companion bill is, plus a
 * link to this one. Used in the companion popovers and in the Failed popover when
 * both twins died.
 */
export function CompanionNote({
  companion,
  onOpenCompanion,
  linkOutHref,
}: {
  companion: BillCompanion;
  onOpenCompanion?: () => void;
  linkOutHref?: string;
}) {
  const number = spacedBillNumber(companion.bill_number);
  return (
    <div className="space-y-2 rounded-md border bg-muted/40 px-3.5 py-3">
      <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Companion bill</p>
      <p className="text-sm leading-relaxed text-foreground">{COMPANION_EXPLAINER}</p>
      {linkOutHref ? (
        <a
          href={linkOutHref}
          target="_blank"
          rel="noopener"
          className="inline-flex items-center gap-1 text-sm font-semibold text-teal-700 hover:text-teal-900 hover:underline"
          onClick={(e) => e.stopPropagation()}
        >
          View {number} <ExternalLink className="h-3 w-3" />
        </a>
      ) : onOpenCompanion ? (
        <button
          type="button"
          className="inline-flex items-center gap-1 text-sm font-semibold text-teal-700 hover:text-teal-900 hover:underline"
          onClick={(e) => {
            e.stopPropagation();
            onOpenCompanion();
          }}
        >
          View {number} <ArrowRightLeft className="h-3 w-3" />
        </button>
      ) : null}
    </div>
  );
}

interface CompanionInfoPopoverProps {
  /** The number of the bill the user is looking at. */
  billNumber: string;
  companion: BillCompanion;
  /** The bill stopped but its companion lives on: the yellow version. */
  movingOn?: boolean;
  /** In-app: open the companion's details. */
  onOpenCompanion?: () => void;
  /** Embed: link out to the companion instead. */
  linkOutHref?: string;
  /** Open the original bill's details, where its failure is explained. */
  onShowWhy?: () => void;
  /** Present only where tracking is allowed and the companion isn't on this board. */
  onTrack?: () => Promise<void>;
  /** The trigger: the card pill, or the round info button on Find Bills. */
  children: React.ReactNode;
}

/**
 * Explains a bill's companion and links to it. Yellow when the bill stopped but its
 * companion (same proposal, other chamber) is still alive or became law, where it
 * replaces the red "why it failed" popover; neutral for any other pair.
 */
export function CompanionInfoPopover({
  billNumber,
  companion,
  movingOn = true,
  onOpenCompanion,
  linkOutHref,
  onShowWhy,
  onTrack,
  children,
}: CompanionInfoPopoverProps) {
  const [tracking, setTracking] = useState(false);
  const isMobile = useIsMobile();
  const stage = !companion.enacted && companion.status ? stageLabel(companion.status) : null;
  const number = spacedBillNumber(companion.bill_number);
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  const Heading = isMobile ? DialogTitle : 'h3';

  const content = (
    <>
      <div className={cn('flex items-center gap-2.5 rounded-t-lg border-b px-4 pb-3 pt-4', movingOn ? 'border-ochre/20 bg-ochre-soft/60' : 'bg-muted/40', isMobile && 'pr-10')}>
        <div className={cn('flex h-7 w-7 items-center justify-center rounded-full', movingOn ? 'bg-ochre-soft text-ochre' : 'bg-secondary text-secondary-foreground')}>
          {movingOn ? <Info className="h-4 w-4" /> : <ArrowRightLeft className="h-4 w-4" />}
        </div>
        <Heading className={cn('text-[15px] font-semibold', movingOn && 'text-ochre')}>
          {movingOn ? 'Its companion is still active' : 'This bill has a companion'}
        </Heading>
      </div>
      <div className="space-y-3.5 px-4 py-4">
        <p className="text-sm leading-relaxed text-foreground">
          {movingOn ? (
            <><span className="font-semibold">{billNumber}</span> stopped, but its companion{' '}</>
          ) : (
            <><span className="font-semibold">{billNumber}</span> has a companion in the other chamber.{' '}</>
          )}
          <span className="font-semibold">{number}</span>{' '}
          {companion.enacted
            ? 'became law'
            : companion.dead
              ? 'has stopped'
              : <>is still moving{stage ? <> (now: {stage})</> : null}</>}.
          {movingOn && <> Follow {number} to keep up with this proposal.</>}
        </p>
        <CompanionNote companion={companion} onOpenCompanion={onOpenCompanion} linkOutHref={linkOutHref} />
        {(onTrack || onShowWhy) && (
          <div className="flex flex-col gap-1.5">
            {onTrack && (
              <Button
                size="sm"
                className="justify-start"
                disabled={tracking}
                onClick={async (e) => {
                  e.stopPropagation();
                  setTracking(true);
                  try {
                    await onTrack();
                  } finally {
                    setTracking(false);
                  }
                }}
              >
                {tracking ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Plus className="mr-1.5 h-3.5 w-3.5" />}
                Track {number}
              </Button>
            )}
            {onShowWhy && (
              <Button
                size="sm"
                variant="ghost"
                className="justify-start text-muted-foreground"
                onClick={(e) => {
                  e.stopPropagation();
                  onShowWhy();
                }}
              >
                <Info className="mr-1.5 h-3.5 w-3.5" /> Why did {billNumber} stop?
              </Button>
            )}
          </div>
        )}
      </div>
    </>
  );

  // Phones: a centered dialog (an anchored popover opens off a narrow screen),
  // same as the Failed popover. The wrapper stops clicks reaching the card.
  if (isMobile) {
    return (
      <span className="contents" onClick={stop}>
        <Dialog>
          <DialogTrigger asChild>{children}</DialogTrigger>
          <DialogContent
            className="flex max-h-[85dvh] w-[calc(100vw-2rem)] max-w-[340px] flex-col gap-0 overflow-y-auto rounded-lg p-0"
            aria-describedby={undefined}
          >
            {content}
          </DialogContent>
        </Dialog>
      </span>
    );
  }

  return (
    <Popover>
      <PopoverTrigger asChild onClick={stop}>
        {children}
      </PopoverTrigger>
      <PopoverContent
        className="w-[340px] rounded-lg p-0 shadow-lg"
        side="right"
        align="start"
        sideOffset={8}
        onClick={stop}
        onPointerDown={stop}
      >
        {content}
      </PopoverContent>
    </Popover>
  );
}

interface CompanionChipProps {
  /** The dead tracked bill; `bill.companion` must be set and alive. */
  bill: Bill;
  onOpenCompanion?: () => void;
  linkOutHref?: string;
  onShowWhy?: () => void;
  onTrack?: () => Promise<void>;
  className?: string;
}

/**
 * Yellow pill shown instead of "Failed | Why? ›" on a dead bill whose companion
 * lives on: a filled label plus an "Info ›" half that opens CompanionInfoPopover.
 */
export function CompanionChip({ bill, className, ...popover }: CompanionChipProps) {
  const companion = bill.companion;
  if (!companion || companion.dead) return null;
  const headline = companionHeadline(companion);
  const stage = !companion.enacted && companion.status ? stageLabel(companion.status) : null;

  return (
    <CompanionInfoPopover billNumber={bill.bill_number} companion={companion} {...popover}>
      <button
        type="button"
        className={cn(
          'inline-flex h-[22px] max-w-full shrink-0 items-stretch overflow-hidden rounded-full border border-ochre text-xs font-semibold leading-none',
          className,
        )}
        onClick={(e) => e.stopPropagation()}
        aria-label={`${headline}${stage ? `, ${stage}` : ''}. ${bill.bill_number} itself stopped. More info.`}
      >
        <span className="flex min-w-0 items-center gap-1 bg-ochre px-2 text-white">
          <ArrowRightLeft className="h-3 w-3 shrink-0" aria-hidden />
          <span className="truncate">{headline}</span>
        </span>
        <span className="flex shrink-0 items-center bg-ochre-soft px-2 text-ochre">Info ›</span>
      </button>
    </CompanionInfoPopover>
  );
}

interface CompanionBadgeProps {
  bill: Pick<Bill, 'bill_number' | 'dead' | 'companion'>;
  onOpenCompanion?: () => void;
  linkOutHref?: string;
  className?: string;
}

/**
 * Quiet "Companion: SB 456" chip for any bill that has a companion, alive or dead.
 * Cards show it unless the bill is dead with a live companion, where the yellow
 * CompanionChip already names it. Renders nothing for a bill without a companion.
 */
export function CompanionBadge({ bill, onOpenCompanion, linkOutHref, className }: CompanionBadgeProps) {
  const companion = bill.companion;
  if (!companion) return null;
  const number = spacedBillNumber(companion.bill_number);

  return (
    <CompanionInfoPopover
      billNumber={bill.bill_number}
      companion={companion}
      movingOn={hasLiveCompanion(bill)}
      onOpenCompanion={onOpenCompanion}
      linkOutHref={linkOutHref}
    >
      <button
        type="button"
        className={cn(
          'inline-flex h-5 shrink-0 items-center gap-1 rounded-full border border-border bg-secondary/60 px-2 text-xs font-medium text-secondary-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          className,
        )}
        onClick={(e) => e.stopPropagation()}
        // Enter/Space would otherwise also reach the card and open its details.
        onKeyDown={(e) => e.stopPropagation()}
        aria-label={`Companion bill: ${number}. More info.`}
      >
        <ArrowRightLeft className="h-3 w-3 shrink-0" aria-hidden />
        Companion: {number}
      </button>
    </CompanionInfoPopover>
  );
}
