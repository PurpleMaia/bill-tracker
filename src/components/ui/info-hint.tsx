'use client';

import * as React from 'react';
import { Info } from 'lucide-react';
import { cn } from '@/lib/core/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

interface InfoHintProps {
  /** What the hint is about, for the button's accessible name. */
  label: string;
  hint: string;
  /** Id of the hidden hint text, so the control it explains can point at it. */
  hintId?: string;
  className?: string;
}

/**
 * An ⓘ button that shows one line of help on hover, and keeps it open on click
 * or tap until clicked again, dismissed with Escape, or clicked away from.
 * For glossary terms use `Term` instead.
 */
export function InfoHint({ label, hint, hintId, className }: InfoHintProps) {
  const [hovered, setHovered] = React.useState(false);
  const [pinned, setPinned] = React.useState(false);
  const fallbackId = React.useId();
  const id = hintId ?? fallbackId;

  const close = () => {
    setHovered(false);
    setPinned(false);
  };

  return (
    <Popover open={hovered || pinned} onOpenChange={(open) => !open && close()}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`About "${label}"`}
          aria-describedby={id}
          // Touch also fires pointerenter; only a mouse hovers.
          onPointerEnter={(e) => e.pointerType === 'mouse' && setHovered(true)}
          onPointerLeave={() => setHovered(false)}
          onClick={(e) => {
            // Replaces Radix's toggle, which would close a hint hover had opened.
            e.preventDefault();
            if (pinned) close();
            else setPinned(true);
          }}
          className={cn(
            '-m-1 inline-flex shrink-0 rounded-full p-1.5 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            className,
          )}
        >
          <Info className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <span id={id} hidden>
        {hint}
      </span>
      <PopoverContent
        side="top"
        collisionPadding={12}
        className="w-auto max-w-[240px] px-3 py-2 text-xs leading-relaxed"
        // Hovering must not move keyboard focus.
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        {hint}
      </PopoverContent>
    </Popover>
  );
}
