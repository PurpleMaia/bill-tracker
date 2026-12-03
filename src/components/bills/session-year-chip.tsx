import { Archive } from 'lucide-react';
import { cn } from '@/lib/core/utils';
import { isPastSessionYear } from '@/lib/bills/session-years';

interface SessionYearChipProps {
  year: number | null | undefined;
  className?: string;
}

/**
 * The bill's session year. A live-session year is a plain muted badge; a past
 * (archived) session adds an archive icon and "Past session" so archived bills
 * can't be mistaken for current ones. Renders nothing without a year.
 */
export function SessionYearChip({ year, className }: SessionYearChipProps) {
  if (typeof year !== 'number') return null;
  const past = isPastSessionYear(year);
  return (
    <span
      title={past ? `${year} session (archived, no longer updated)` : `${year} session`}
      className={cn(
        'inline-flex h-5 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-1.5 text-xs font-medium leading-none',
        past
          ? 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300'
          : 'border-transparent bg-secondary text-muted-foreground',
        className,
      )}
    >
      {past && <Archive className="h-3 w-3" aria-hidden />}
      {year}
      {past && <span>· Past session</span>}
    </span>
  );
}
