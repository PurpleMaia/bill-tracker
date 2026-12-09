'use client';

import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Info, Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/lib/core/utils';
import { stageIndexAt, type SummaryStage } from '@/lib/ai/summary-stages';

interface SummarizeButtonProps {
  label: string;
  loading: boolean;
  /** Progress labels shown while loading (see summaryStages). */
  stages: SummaryStage[];
  onClick: () => void;
  /** What the button does, behind an (i) button beside it instead of subtext. */
  info?: ReactNode;
  /** 'compact' fits a section header row: shorter, never wraps. */
  size?: 'default' | 'compact';
  /** Applied to the row holding the button and its info button. */
  className?: string;
}

/**
 * The one 'create an AI summary' button. A real button (outlined, with a
 * hit area) in a muted green, so it sits quietly under the text it
 * summarizes. While loading, it steps through `stages` and dots show which one
 * is up. `info` goes in a popover (tap-friendly, unlike a tooltip).
 */
export function SummarizeButton({
  label,
  loading,
  stages,
  onClick,
  info,
  size = 'default',
  className,
}: SummarizeButtonProps) {
  const compact = size === 'compact';
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (!loading) {
      setStartedAt(null);
      return;
    }
    const start = Date.now();
    setStartedAt(start);
    setNow(start);
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [loading]);

  const stageIndex =
    loading && startedAt !== null ? stageIndexAt(stages, now - startedAt) : 0;
  const stage = stages[stageIndex];

  return (
    <div className={cn('flex items-center gap-1', className)}>
      <Button
        type='button'
        variant='outline'
        size='sm'
        onClick={onClick}
        disabled={loading}
        aria-busy={loading}
        className={cn(
          'gap-1.5 border-olive-dark/20 bg-olive-soft/30 text-xs font-medium text-olive-dark/80 shadow-none',
          compact ? 'h-7 px-2' : 'h-auto min-h-8 whitespace-normal px-2.5 py-1.5 text-left',
          'hover:border-olive-dark/35 hover:bg-olive-soft/60 hover:text-olive-dark disabled:opacity-100',
          '[&_svg]:size-3.5',
        )}
      >
        {loading ? (
          <Loader2 className='animate-spin' aria-hidden='true' />
        ) : (
          <Sparkles aria-hidden='true' />
        )}
        <span aria-live='polite'>{loading && stage ? stage.label : label}</span>
        {loading && stages.length > 1 && (
          <span className='ml-0.5 flex shrink-0 gap-0.5' aria-hidden='true'>
            {stages.map((s, i) => (
              <span
                key={s.label}
                className={cn(
                  'h-1 w-1 rounded-full transition-colors',
                  i <= stageIndex ? 'bg-olive-dark/70' : 'bg-olive-dark/20',
                )}
              />
            ))}
          </span>
        )}
      </Button>
      {info && <InfoPopover compact={compact}>{info}</InfoPopover>}
    </div>
  );
}

/**
 * An (i) that opens on hover (mouse) and on click (any pointer). A hover
 * peek closes when the pointer leaves; a click pins it open until clicked
 * again, Escape, or a click outside. Touch has no hover, so a tap pins.
 */
function InfoPopover({ children, compact }: { children: ReactNode; compact: boolean }) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };
  const peek = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    cancelClose();
    setOpen(true);
  };
  // A short grace period lets the pointer cross the gap into the popover.
  const unpeek = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || pinned) return;
    cancelClose();
    closeTimer.current = setTimeout(() => setOpen(false), 150);
  };
  useEffect(() => cancelClose, []);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        // Escape / outside click: close and unpin.
        if (!next) {
          setOpen(false);
          setPinned(false);
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="About this AI summary"
          aria-expanded={open}
          onPointerEnter={peek}
          onPointerLeave={unpeek}
          onClick={() => {
            cancelClose();
            const nextPinned = !pinned;
            setPinned(nextPinned);
            setOpen(nextPinned);
          }}
          className={cn(
            'shrink-0 text-olive-dark/60 hover:bg-olive-soft/50 hover:text-olive-dark [&_svg]:size-4',
            compact ? 'h-7 w-7' : 'h-8 w-8',
          )}
        >
          <Info aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="start"
        sideOffset={8}
        onPointerEnter={peek}
        onPointerLeave={unpeek}
        // Hover-opened: don't pull focus off what the user was doing.
        onOpenAutoFocus={(e) => {
          if (!pinned) e.preventDefault();
        }}
        className="w-80 max-w-[calc(100vw-2rem)] p-4 text-sm leading-relaxed"
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
