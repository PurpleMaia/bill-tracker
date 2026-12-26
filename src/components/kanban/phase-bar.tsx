'use client';

import { cn } from '@/lib/core/utils';

export interface PhaseStop {
  label: string;
  /** Index of the phase's first column. */
  start: number;
  /** How many columns the phase has. */
  count: number;
}

/**
 * Phones: the bar under the board. One button per phase, with a dot for each of
 * its columns; the dot of the column in view is filled and the phase is tinted.
 * So one control says where you are and jumps you somewhere else, in thumb reach.
 */
export function PhaseBar({ stops, activeColumn, onJump }: {
  stops: PhaseStop[];
  activeColumn: number;
  onJump: (columnIndex: number) => void;
}) {
  return (
    <nav
      aria-label="Jump to a phase"
      data-page-tour="phase-jump"
      className="grid shrink-0 grid-cols-4 gap-1 border-t border-rule bg-paper-raised px-2 pb-[calc(0.375rem+env(safe-area-inset-bottom))] pt-1.5 md:hidden"
    >
      {stops.map(({ label, start, count }) => {
        const active = activeColumn >= start && activeColumn < start + count;
        return (
          <button
            key={label}
            type="button"
            aria-current={active ? 'true' : undefined}
            onClick={() => onJump(start)}
            className={cn(
              'flex h-12 min-w-0 flex-col items-center justify-center gap-1.5 rounded-md text-[13px] leading-none tracking-[-0.01em] transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
              active ? 'bg-ulu-100 font-bold text-ulu' : 'font-medium text-foreground',
            )}
          >
            <span className="flex h-1.5 items-center gap-1" aria-hidden="true">
              {Array.from({ length: count }, (_, i) => (
                <span
                  key={i}
                  className={cn(
                    'h-1.5 rounded-full transition-all duration-200 motion-reduce:transition-none',
                    start + i === activeColumn ? 'w-4 bg-ulu' : active ? 'w-1.5 bg-ulu/35' : 'w-1.5 bg-ink/25',
                  )}
                />
              ))}
            </span>
            {label}
          </button>
        );
      })}
    </nav>
  );
}
