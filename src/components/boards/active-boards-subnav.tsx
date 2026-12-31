'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Building2, Star, type LucideIcon } from 'lucide-react';
import { listBefore } from '@/hooks/use-list-place';
import { TeamIcon } from '@/components/ui/team-icon';
import { useAuth } from '@/hooks/contexts/auth-context';
import { cn } from '@/lib/core/utils';
import {
  COMMUNITY_BROWSE,
  COMMUNITY_FOLLOWING,
  communityTab,
  publicBoardPath,
  type CommunityTab,
} from '@/lib/boards/board-routes';

const TABS: { id: CommunityTab; href: string; label: string; icon: LucideIcon }[] = [
  { id: 'browse', href: COMMUNITY_BROWSE, label: 'Browse', icon: Building2 },
  { id: 'following', href: COMMUNITY_FOLLOWING, label: 'Following', icon: Star },
];

/**
 * Community's tabs. `compact` is for the phone header, where an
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
    ? [...TABS, { id: 'your-organization' as const, href: publicBoardPath(ownSlug), label: 'Your team', icon: TeamIcon }]
    : TABS;
  // A board opened from Following stays under Following.
  const activeTab = communityTab(listBefore(pathname) ?? pathname, ownSlug);

  return (
    <nav
      aria-label="Community"
      className={cn('inline-flex h-10 items-center rounded-md bg-secondary p-1 shadow-sm', className)}
    >
      {tabs.map(({ id, href, label, icon: Icon }) => {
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
            {/* The narrowest phones only have room for the words. */}
            <Icon className={iconOnly ? 'h-5 w-5' : cn('mr-1.5 h-4 w-4', compact && 'max-[379px]:hidden')} aria-hidden="true" />
            {!iconOnly && label}
          </Link>
        );
      })}
    </nav>
  );
}
