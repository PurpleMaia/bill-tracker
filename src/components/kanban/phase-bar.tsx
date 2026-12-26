'use client';

import { cn } from '@/lib/core/utils';

export interface PhaseStop {
  label: string;
  /** Index of the phase's first column. */
  start: number;
  /** How many columns the phase has. */
  columns: number;
  /** How many bills are in those columns now. */
  bills: number;
}

/** The columns on screen, and the one the board is "at" (its phase is tinted). */
export interface ColumnsInView {
  first: number;
  last: number;
  current: number;
}

/**
 * The bar under the board. One button per phase, with a dot for each of its
 * columns; dots of columns on screen are filled and the phase you are at is
 * tinted. So one control says where you are and jumps you somewhere else. Phones
 * show one column at a time and leave out the bill counts, which don't fit.
 */
export function PhaseBar({ stops, inView, onJump }: {
  stops: PhaseStop[];
  inView: ColumnsInView;
  onJump: (columnIndex: number) => void;
}) {
  const single = inView.first === inView.last;
  return (
    <nav
      aria-label="Jump to a phase"
      data-page-tour="phase-jump"
      className="shrink-0 border-t border-rule bg-paper-raised px-2 pb-[calc(0.375rem+env(safe-area-inset-bottom))] pt-1.5"
    >
      <div className="mx-auto grid max-w-2xl grid-cols-4 gap-1 md:gap-2">
        {stops.map(({ label, start, columns, bills }) => {
          const active = inView.current >= start && inView.current < start + columns;
          return (
            <button
              key={label}
              type="button"
              aria-current={active ? 'true' : undefined}
              aria-label={`${label}, ${bills} ${bills === 1 ? 'bill' : 'bills'}`}
              onClick={() => onJump(start)}
              className={cn(
                'flex h-12 min-w-0 flex-col items-center justify-center gap-1.5 rounded-md text-[13px] leading-none tracking-[-0.01em] transition-colors md:text-sm md:leading-none',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                active ? 'bg-ulu-100 font-bold text-ulu' : 'font-medium text-foreground md:hover:bg-paper-sunk',
              )}
            >
              <span className="flex h-1.5 items-center gap-1" aria-hidden="true">
                {Array.from({ length: columns }, (_, i) => {
                  const shown = start + i >= inView.first && start + i <= inView.last;
                  return (
                    <span
                      key={i}
                      className={cn(
                        'h-1.5 rounded-full transition-all duration-200 motion-reduce:transition-none',
                        shown && single ? 'w-4' : 'w-1.5',
                        shown ? 'bg-ulu' : active ? 'bg-ulu/35' : 'bg-ink/25',
                      )}
                    />
                  );
                })}
              </span>
              <span>
                {label}
                <span className="ml-1.5 hidden font-medium tabular-nums opacity-75 md:inline">{bills}</span>
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
