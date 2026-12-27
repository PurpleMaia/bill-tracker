'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { FileText, Landmark } from 'lucide-react';
import { cn } from '@/lib/core/utils';
import { useTestimonyOpportunities } from '@/hooks/use-testimony-opportunities';
import { CONTACT_HREF, TESTIMONY_HREF } from '@/lib/take-action/routes';

/**
 * Header tabs for Take Action — Testimony and Contact Legislators — styled
 * like the board's ViewToggle. Testimony carries one badge: bills with a
 * hearing still open to the public that the viewer hasn't sent testimony for. `compact`
 * renders icon-only tabs (count kept, accessible labels) for the mobile header.
 */
export function TakeActionSubNav({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const pathname = usePathname();
  // Minute clock so a hearing drops out of the count once it starts.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const { needsTestimony, ready } = useTestimonyOpportunities(now);

  const tabs = [
    {
      href: TESTIMONY_HREF,
      label: 'Testimony',
      icon: FileText,
      count: ready ? needsTestimony : null,
      countLabel: (n: number) => `${n} hearing${n === 1 ? '' : 's'} coming up you haven’t sent testimony for`,
    },
    { href: CONTACT_HREF, label: 'Contact Legislators', icon: Landmark, count: null, countLabel: (n: number) => `${n}` },
  ];

  return (
    <nav
      aria-label="Take Action"
      className={cn('inline-flex h-10 items-center rounded-md bg-secondary p-1 shadow-sm', className)}
    >
      {tabs.map(({ href, label, icon: Icon, count, countLabel }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            aria-label={compact ? label : undefined}
            title={compact ? label : undefined}
            className={cn(
              'inline-flex items-center justify-center whitespace-nowrap rounded-sm py-1.5 text-sm font-medium transition-all',
              compact ? 'px-2' : 'px-3',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ring-offset-background',
              active
                ? 'bg-primary text-white shadow-sm'
                : 'text-secondary-foreground hover:bg-white/50',
            )}
          >
            <Icon className={compact ? 'h-5 w-5' : 'mr-1.5 h-4 w-4'} aria-hidden="true" />
            {!compact && label}
            {count !== null && count > 0 && (
              <span
                title={countLabel(count)}
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-xs font-semibold leading-none',
                  compact ? 'ml-1' : 'ml-1.5',
                  active ? 'bg-white/20 text-white' : 'bg-background text-muted-foreground',
                )}
              >
                {count}
                <span className="sr-only"> ({countLabel(count)})</span>
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
