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
  /** Per column, how many bills have an update this person has not opened. */
  news: number[];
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
 * bold; pressing a phase scrolls to it. A column with updates you have not
 * opened keeps a bright segment until you open them. Phones show one column at a
 * time and leave out the bill counts, which don't fit.
 */
export function PhaseBar({ stops, inView, onJump }: {
  stops: PhaseStop[];
  inView: ColumnsInView;
  onJump: (columnIndex: number) => void;
}) {
  // Phones put "2 new" on a second line: every phase moves up for it, so they stay level.
  const anyNew = stops.some(({ news }) => news.some((n) => n > 0));
  return (
    <nav
      aria-label="Jump to a phase"
      data-page-tour="phase-jump"
      className="shrink-0 bg-paper-raised px-3 pb-[env(safe-area-inset-bottom)]"
    >
      {/* On phones "First chamber", the longest name, gets the room to show whole. */}
      <div className="mx-auto grid max-w-3xl grid-cols-[1.35fr_1fr_1.1fr_1fr] gap-1.5 md:grid-cols-4 md:gap-3">
        {stops.map(({ label, start, columns, bills, news }) => {
          const fresh = news.reduce((a, b) => a + b, 0);
          const active = inView.current >= start && inView.current < start + columns;
          return (
            <button
              key={label}
              type="button"
              aria-current={active ? 'true' : undefined}
              aria-label={`${label}, ${bills} ${bills === 1 ? 'bill' : 'bills'}${fresh > 0 ? `, ${fresh} new` : ''}`}
              onClick={() => onJump(start)}
              className={cn(
                'group flex h-14 min-w-0 flex-col items-stretch justify-start text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:pt-2.5',
                anyNew ? 'pt-1.5' : 'pt-2.5',
              )}
            >
              <span className="flex h-1.5 shrink-0 items-start gap-0.5" aria-hidden="true">
                {Array.from({ length: columns }, (_, i) => {
                  const shown = start + i >= inView.first && start + i <= inView.last;
                  return (
                    <span
                      key={i}
                      className={cn(
                        'flex-1 transition-all duration-200 motion-reduce:transition-none',
                        shown ? 'h-1.5' : 'h-1',
                        news[i] > 0 ? 'bg-news-bright' : shown ? 'bg-ulu' : 'bg-ink/20',
                      )}
                    />
                  );
                })}
              </span>
              <span
                className={cn(
                  'block truncate text-[13px] leading-5 tracking-[-0.01em] md:mt-2.5 md:text-[15px]',
                  anyNew ? 'mt-1.5' : 'mt-2.5',
                  active ? 'font-bold text-ulu' : 'text-ink-muted group-hover:text-ink',
                )}
              >
                {label}
                <span className="ml-1.5 hidden font-medium tabular-nums opacity-75 md:inline">{bills}</span>
                {fresh > 0 && <span className="hidden font-bold text-news md:inline"> · {fresh} new</span>}
              </span>
              {fresh > 0 && <span className="block text-[13px] font-bold leading-4 text-news md:hidden">{fresh} new</span>}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
