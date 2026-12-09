'use client';

import React, { useState } from 'react';
import { ArrowRightLeft, ExternalLink, Info, Loader2, Plus } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/core/utils';
import { companionHeadline } from '@/lib/bills/companions';
import { stageLabel } from '@/lib/bills/stage-labels';
import type { Bill } from '@/types/legislation';

interface CompanionChipProps {
  /** The dead tracked bill; `bill.companion` must be set. */
  bill: Bill;
  /** In-app: open the companion's details (sets ?bill=<companion.id>). */
  onOpenCompanion?: () => void;
  /** Embed: link out to the companion on the main site instead. */
  linkOutHref?: string;
  /** Open the original bill's details, where its failure is explained. */
  onShowWhy?: () => void;
  /** Present only where tracking is allowed and the companion isn't on this board. */
  onTrack?: () => Promise<void>;
  className?: string;
}

/**
 * Replaces the "Failed" pill on a dead bill whose companion (same measure, other
 * chamber) is still alive: "Moving as SB 456 · <stage>". The original bill's failure
 * stays one click away ("Why did HB 123 stop?").
 */
export function CompanionChip({ bill, onOpenCompanion, linkOutHref, onShowWhy, onTrack, className }: CompanionChipProps) {
  const [tracking, setTracking] = useState(false);
  const companion = bill.companion;
  if (!companion) return null;

  const headline = companionHeadline(companion);
  const stage = !companion.enacted && companion.status ? stageLabel(companion.status) : null;
  const number = companion.bill_number;

  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <Popover>
      <PopoverTrigger asChild onClick={stop}>
        <button
          type="button"
          className={cn(
            'inline-flex h-[22px] max-w-full shrink-0 items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2 text-xs font-semibold leading-none text-primary',
            className,
          )}
          aria-label={`${headline}${stage ? `, ${stage}` : ''}. ${bill.bill_number} itself stopped.`}
        >
          <ArrowRightLeft className="h-3 w-3 shrink-0" aria-hidden />
          <span className="truncate">
            {headline}
            {stage && <span className="font-normal"> · {stage}</span>}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-72 space-y-3 text-sm"
        onClick={stop}
        onPointerDown={stop}
      >
        <p className="leading-relaxed">
          <span className="font-semibold">{bill.bill_number}</span> stopped, but the same measure is{' '}
          {companion.enacted ? 'now law' : 'still moving'} as its companion{' '}
          <span className="font-semibold">{number}</span>
          {stage ? <> (now: {stage})</> : null}.
        </p>
        <div className="flex flex-col gap-1.5">
          {linkOutHref ? (
            <Button asChild size="sm" variant="outline" className="justify-start">
              <a href={linkOutHref} target="_blank" rel="noopener">
                <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Open {number}
              </a>
            </Button>
          ) : onOpenCompanion ? (
            <Button size="sm" variant="outline" className="justify-start" onClick={onOpenCompanion}>
              <ArrowRightLeft className="mr-1.5 h-3.5 w-3.5" /> Open {number}
            </Button>
          ) : null}
          {onTrack && (
            <Button
              size="sm"
              className="justify-start"
              disabled={tracking}
              onClick={async () => {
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
            <Button size="sm" variant="ghost" className="justify-start text-muted-foreground" onClick={onShowWhy}>
              <Info className="mr-1.5 h-3.5 w-3.5" /> Why did {bill.bill_number} stop?
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
