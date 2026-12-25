import { cn, formatBillStatusName } from '@/lib/core/utils';
import { getColumnPhaseBg, getLegislativePhase } from '@/lib/bills/kanban-columns';
import { getStatusChipClasses } from '@/components/search/status-chip-classes';

interface BillBandProps {
  /** The bill number, or a link wrapping it. */
  number: React.ReactNode;
  year?: number | null;
  status?: string | null;
  dead?: boolean;
  /** Pinned to the right of the band (position chip, menu, Follow…). */
  right?: React.ReactNode;
  className?: string;
}

/**
 * The tinted reference band across the top of a bill card: bill number, year
 * and status as white pills on the bill's phase tint (the colour of its board
 * column; red when it failed). Find Bills, Take Action and Community cards all
 * open with it so a long list splits into clearly separate cards.
 */
export function BillBand({ number, year, status, dead, right, className }: BillBandProps) {
  const failed = dead && getLegislativePhase(status) !== 'vetoed';
  return (
    <div
      className={cn(
        'flex min-h-11 flex-wrap items-center gap-1.5 border-b border-ink/10 px-4 py-2',
        failed ? 'bg-lehua-100' : getColumnPhaseBg(status ?? ''),
        className,
      )}
    >
      <span className="docket rounded-full bg-card px-2 py-[3px] text-primary">{number}</span>
      {year && (
        <span className="inline-flex h-5 items-center rounded-full bg-card px-2 text-xs font-semibold text-muted-foreground">
          {year}
        </span>
      )}
      {failed ? (
        <span className="inline-flex h-5 items-center rounded-full bg-card px-2 text-xs font-semibold text-lehua">
          Failed
        </span>
      ) : (
        status && (
          <span
            className={cn(
              'inline-flex h-5 items-center rounded-full border px-2 text-xs font-semibold',
              getStatusChipClasses(status),
              'border-transparent bg-card',
            )}
          >
            {formatBillStatusName(status)}
          </span>
        )
      )}
      {right && <div className="ml-auto flex shrink-0 items-center gap-1.5">{right}</div>}
    </div>
  );
}
