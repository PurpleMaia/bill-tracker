'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Building2 } from 'lucide-react';
import { useAuth } from '@/hooks/contexts/auth-context';
import { cn } from '@/lib/core/utils';
import {
  COMMUNITY_BROWSE,
  COMMUNITY_FOLLOWING,
  communityTab,
  publicBoardPath,
  type CommunityTab,
} from '@/lib/boards/board-routes';

const TABS: { id: CommunityTab; href: string; label: string }[] = [
  { id: 'browse', href: COMMUNITY_BROWSE, label: 'Browse' },
  { id: 'following', href: COMMUNITY_FOLLOWING, label: 'Following' },
];

/**
 * Community's tabs, in words. `compact` is for the phone header, where an
 * admin's third tab only has room for an icon.
 */
export function ActiveBoardsSubNav({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const pathname = usePathname();
  const { activeTenant } = useAuth();
  // Admins get their own org's board, at the same /community/<slug> link they
  // share, so they can check how it looks to others (even while private).
  const ownSlug = activeTenant?.orgRole === 'admin' ? activeTenant.slug : null;
  const tabs = ownSlug
    ? [...TABS, { id: 'your-organization' as const, href: publicBoardPath(ownSlug), label: 'Your organization' }]
    : TABS;
  const activeTab = communityTab(pathname, ownSlug);

  return (
    <nav
      aria-label="Community"
      className={cn('inline-flex h-10 items-center rounded-md bg-secondary p-1 shadow-sm', className)}
    >
      {tabs.map(({ id, href, label }) => {
        const active = activeTab === id;
        const iconOnly = compact && id === 'your-organization';
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            aria-label={iconOnly ? label : undefined}
            title={iconOnly ? label : undefined}
            className={cn(
              'inline-flex h-full items-center justify-center whitespace-nowrap rounded-sm text-sm font-medium transition-all',
              compact ? 'px-2.5 max-[359px]:px-1.5' : 'px-3',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ring-offset-background',
              active
                ? 'bg-primary text-white shadow-sm'
                : 'text-secondary-foreground hover:bg-white/50',
            )}
          >
            {iconOnly ? <Building2 className="h-5 w-5" aria-hidden="true" /> : label}
          </Link>
        );
      })}
    </nav>
  );
}
