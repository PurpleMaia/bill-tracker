import { cn } from '@/lib/core/utils';
import { isPastSessionYear } from '@/lib/bills/session-years';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

interface SessionYearChipProps {
  year: number | null | undefined;
  className?: string;
}

/**
 * The bill's session year. A live-session year is a solid brand-teal badge; a
 * past (archived) session is the lighter, muted badge, so archived bills can't
 * be mistaken for current ones. The tooltip says which; screen readers get the
 * same meaning inline. Renders nothing without a year.
 */
export function SessionYearChip({ year, className }: SessionYearChipProps) {
  if (typeof year !== 'number') return null;
  const past = isPastSessionYear(year);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          className={cn(
            'inline-flex h-5 shrink-0 cursor-default items-center whitespace-nowrap rounded-full px-2 text-xs font-semibold leading-none focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            past
              ? // Recedes: a sunk grey pill with muted text.
                'bg-paper-sunk text-muted-foreground'
              : // Stands out: teal outline, so the live session reads first
                // without competing with the teal bill-number pill beside it.
                'border border-primary/40 bg-card text-primary',
            className,
          )}
        >
          {year}
          {past && <span className="sr-only">, past session</span>}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">
        {past
          ? `${year} session. This session is archived, so its status is no longer updated.`
          : `${year} session. This is the current legislative session.`}
      </TooltipContent>
    </Tooltip>
  );
}
