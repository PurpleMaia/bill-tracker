'use client';

import { ArrowRight } from 'lucide-react';
import { isFiscalBill } from '@/lib/bills/dead-bill';
import { plainNumber } from '@/lib/bills/companions';
import { cn } from '@/lib/core/utils';
import type { BillCompanion } from '@/types/legislation';

const BADGE = 'inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-sm border px-2 text-[13px] font-semibold leading-[22px]';

/**
 * The three facts that get a badge: the session (Hawaiʻi reuses bill numbers
 * every session), Fiscal, and the companion bill, which opens it.
 */
export function BillBadges({
  year,
  session = false,
  committeeAssignment,
  companion,
  onOpenCompanion,
  className,
}: {
  year: number | null | undefined;
  /** "2027 session" instead of "2027". */
  session?: boolean;
  committeeAssignment: string | null | undefined;
  companion?: BillCompanion | null;
  onOpenCompanion?: (id: string) => void;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-center gap-1.5 empty:hidden', className)}>
      {year != null && (
        <span className={cn(BADGE, 'border-rule-strong bg-paper-raised text-ink')}>{session ? `${year} session` : year}</span>
      )}
      {committeeAssignment && isFiscalBill(committeeAssignment) && (
        <span className={cn(BADGE, 'border-olive-dark bg-olive-soft text-olive-dark')} title="Goes to a money committee">
          Fiscal
        </span>
      )}
      {companion && onOpenCompanion && (
        <button
          type="button"
          onClick={() => onOpenCompanion(companion.id)}
          aria-label={`Open companion bill ${plainNumber(companion.bill_number)}`}
          className={cn(
            BADGE,
            // z-10: on a card the title's click area covers everything else.
            'relative z-10 border-ochre bg-ochre-50 text-alaea-800 transition-colors duration-100 hover:bg-alaea-800 hover:text-paper-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
          )}
        >
          Companion {plainNumber(companion.bill_number)}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
