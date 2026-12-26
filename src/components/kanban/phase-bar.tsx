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

/** The columns on screen, and the one the board is "at" (its phase is bold). */
export interface ColumnsInView {
  first: number;
  last: number;
  current: number;
}

/**
 * The bar under the board: a track cut into one segment per column, grouped by
 * phase. Segments of columns on screen are filled and the phase you are at is
 * bold; pressing a phase scrolls to it. Phones show one column at a time and
 * leave out the bill counts, which don't fit.
 */
export function PhaseBar({ stops, inView, onJump }: {
  stops: PhaseStop[];
  inView: ColumnsInView;
  onJump: (columnIndex: number) => void;
}) {
  return (
    <nav
      aria-label="Jump to a phase"
      data-page-tour="phase-jump"
      className="shrink-0 bg-paper-raised px-3 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto grid max-w-3xl grid-cols-4 gap-1.5 md:gap-3">
        {stops.map(({ label, start, columns, bills }) => {
          const active = inView.current >= start && inView.current < start + columns;
          return (
            <button
              key={label}
              type="button"
              aria-current={active ? 'true' : undefined}
              aria-label={`${label}, ${bills} ${bills === 1 ? 'bill' : 'bills'}`}
              onClick={() => onJump(start)}
              className="group h-14 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <span className="flex h-1.5 items-start gap-0.5" aria-hidden="true">
                {Array.from({ length: columns }, (_, i) => {
                  const shown = start + i >= inView.first && start + i <= inView.last;
                  return (
                    <span
                      key={i}
                      className={cn(
                        'flex-1 transition-all duration-200 motion-reduce:transition-none',
                        shown ? 'h-1.5 bg-ulu' : 'h-1 bg-ink/20',
                      )}
                    />
                  );
                })}
              </span>
              <span
                className={cn(
                  'mt-2.5 block truncate text-[13px] leading-5 tracking-[-0.01em] md:text-[15px]',
                  active ? 'font-bold text-ulu' : 'text-ink-muted group-hover:text-ink',
                )}
              >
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
