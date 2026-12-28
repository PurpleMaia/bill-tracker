import { APPEAR } from '@/lib/core/motion';
import { cn } from '@/lib/core/utils';

interface PageIntroProps {
  /** Small line above the title saying what the page is for in the bigger
   *  picture ("Take action · Speak up before the vote"), not just its name. */
  kicker?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Buttons set right of the title (wrap under it on phones). */
  actions?: React.ReactNode;
  /** Extra content under the description (a summary line, stats, etc). */
  children?: React.ReactNode;
  className?: string;
  /** Heading level for the title; pages with their own (sr-only) h1 pass 'h2'. */
  titleAs?: 'h1' | 'h2';
  /** Community is Purple (Find Bills' SearchIntro is Olive Green). Take Action's
   *  follows the list on show: `due` waits on you, `started` isn't finished,
   *  `done` is. White text on all; a change of tone fades. */
  tone?: keyof typeof TONE_BG;
  /** Path to the section's page icon (an SVG in public/icons/pages), shown in
   *  its own colours on a white tile left of the title. */
  icon?: string;
}

const TONE_BG = {
  blue: 'bg-primary',
  purple: 'bg-uala',
  due: 'bg-alaea',
  started: 'bg-ochre',
  done: 'bg-kalo-600',
} as const;

/**
 * The section's page icon in its original colours on a white tile, so it
 * reads on the panel that shares its colour. Decorative: the title names the page.
 */
export function PageIcon({ src }: { src: string }) {
  return (
    <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-paper-raised p-1 shadow-[0_1px_2px_hsl(var(--ink)/0.2)] sm:h-[88px] sm:w-[88px] sm:p-1.5">
      {/* eslint-disable-next-line @next/next/no-img-element -- small static SVG */}
      <img src={src} alt="" className="h-full w-full object-contain" />
    </span>
  );
}

/**
 * The coloured title panel for Take Action and Community. It matches Find
 * Bills' SearchIntro, so each section opens the same way: a kicker, a Franklin
 * headline beside the page icon, one-sentence description, in that section's
 * colour. The text is centred on the icon, or level with its top on phones,
 * where it wraps taller than the icon.
 */
export function PageIntro({
  kicker,
  title,
  description,
  actions,
  children,
  className,
  titleAs: Title = 'h1',
  tone = 'blue',
  icon,
}: PageIntroProps) {
  return (
    <div
      className={cn(
        APPEAR,
        'rounded-xl p-5 text-primary-foreground shadow-[0_1px_3px_hsl(var(--ink)/0.12)] sm:p-6',
        'transition-colors duration-300 motion-reduce:transition-none',
        TONE_BG[tone],
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 sm:flex-nowrap">
        <div className="flex min-w-0 basis-full items-start gap-4 sm:flex-1 sm:basis-auto sm:items-center sm:gap-5">
          {icon && <PageIcon src={icon} />}
          <div className="min-w-0">
            {/* Kicker: md+ only. On phones it wrapped to two lines and pushed the title down. */}
            {kicker && <p className="mb-1.5 hidden text-xs font-semibold text-primary-foreground md:block">{kicker}</p>}
            <Title className="font-display text-[26px] font-bold leading-[30px] tracking-[-0.025em] sm:text-[30px] sm:leading-[34px]">
              {title}
            </Title>
            {description && (
              <p className="mt-1 text-sm text-primary-foreground">{description}</p>
            )}
          </div>
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2 self-start">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
