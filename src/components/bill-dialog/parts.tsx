import { cn } from '@/lib/core/utils';
import { parseLocalDate } from '@/lib/core/utils';

/** Text link used throughout the bill dialog. */
export const LINK =
  'rounded-sm font-semibold text-ulu underline decoration-1 underline-offset-[3px] hover:decoration-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:no-underline';

/** Padding shared by every panel in the dialog. */
export const PANEL = 'p-4 md:p-6';

export function SectionTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn('mb-3 font-display text-xl font-extrabold leading-[26px] tracking-[-0.01em] focus:outline-none', className)}
      {...props}
    />
  );
}

/** "Feb 4" */
export function shortDay(date: string | null | undefined): string | null {
  const parsed = date ? parseLocalDate(date) : null;
  return parsed ? parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : null;
}

/** Things that happened, newest first, on one thin line. Sits on `paper-sunk`. */
export function Timeline({ children, className }: { children: React.ReactNode; className?: string }) {
  return <ol className={cn('grid gap-2', className)}>{children}</ol>;
}

const DOT = {
  plain: 'left-[-20px] top-[19px] h-2 w-2 bg-ink-muted',
  report: 'left-[-20px] top-[18px] h-2 w-2 bg-ink-muted',
  draft: 'left-[-22px] top-[17px] h-3 w-3 bg-ulu',
  waiting: 'left-[-22px] top-1 h-3 w-3 border-2 border-ink-muted bg-paper-sunk',
} as const;

export function TimelineItem({
  dot = 'plain',
  className,
  children,
}: {
  dot?: keyof typeof DOT;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <li className={cn('group/entry relative ml-5', dot !== 'waiting' && 'rounded-md bg-paper-raised p-3', className)}>
      <span aria-hidden="true" className={cn('absolute z-[1] rounded-full', DOT[dot])} />
      <span
        aria-hidden="true"
        className={cn(
          'absolute bottom-[-31px] left-[-17px] w-0.5 bg-rule-strong/50 group-last/entry:hidden',
          dot === 'waiting' ? 'top-4' : 'top-[23px]',
        )}
      />
      {children}
    </li>
  );
}
