import { cn } from '@/lib/core/utils';

interface PageIntroProps {
  /** Small line above the title ("Take action · Testimony"). */
  kicker: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Buttons set right of the title (wrap under it on phones). */
  actions?: React.ReactNode;
  /** Extra content under the description (a summary line, stats, etc). */
  children?: React.ReactNode;
  className?: string;
  /** Heading level for the title; pages with their own (sr-only) h1 pass 'h2'. */
  titleAs?: 'h1' | 'h2';
}

/**
 * The Dark Blue title panel for Take Action and Community. It matches Find
 * Bills' SearchIntro, so each section opens the same way: kicker, Franklin
 * headline, one-sentence description.
 */
export function PageIntro({ kicker, title, description, actions, children, className, titleAs: Title = 'h1' }: PageIntroProps) {
  return (
    <div
      className={cn(
        'rounded-xl bg-primary p-5 text-primary-foreground shadow-[0_1px_3px_hsl(var(--ink)/0.12)] sm:p-6',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-primary-foreground/80">{kicker}</p>
          <Title className="mt-1.5 font-display text-[26px] font-bold leading-[30px] tracking-[-0.025em] sm:text-[30px] sm:leading-[34px]">
            {title}
          </Title>
          {description && (
            <p className="mt-1 max-w-xl text-sm text-primary-foreground/85">{description}</p>
          )}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
