'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { KanbanSquareIcon, Megaphone, Search, Users } from 'lucide-react';
import { cn } from '@/lib/core/utils';
import { TAKE_ACTION_ROOT, isTakeActionPath } from '@/lib/take-action/routes';
import { isActiveBoardsPath } from '@/lib/boards/board-routes';

export const NAV_ITEMS = [
  // `image` is the section's brand icon (also on its page title panel), shown in
  // the mobile menu (Your Tracker uses the main logo). `icon` is kept for any
  // future compact use.
  { href: '/find-bills', label: 'Find Bills', icon: Search, image: '/icons/pages/find-bills.svg' },
  { href: '/tracker', label: 'Your Tracker', icon: KanbanSquareIcon, image: '/logo.svg' },
  // Testimony + Contact Legislators; /take-action lands on the Testimony tab.
  {
    href: TAKE_ACTION_ROOT,
    label: 'Take Action',
    icon: Megaphone,
    image: '/icons/pages/take-action.svg',
  },
  // Lands on Browse, the first tab: every public board opens from there, even
  // signed out. Following is one tab over.
  { href: '/community', label: 'Community', icon: Users, image: '/icons/pages/community.svg' },
] as const;

export function isNavItemActive(href: string, pathname: string) {
  // '/' is Find Bills (the landing page), so the bare root highlights that tab.
  if (href === '/find-bills') return pathname === '/' || pathname.startsWith('/find-bills');
  // Community owns the whole /community tree, org boards included, so the tab
  // stays highlighted on Following and shared board links too.
  if (href === '/community') return isActiveBoardsPath(pathname);
  if (href === TAKE_ACTION_ROOT) return isTakeActionPath(pathname);
  return pathname.startsWith(href);
}

export function HeaderNav() {
  const pathname = usePathname();

  // Tighter gap below xl so this cluster fits its grid track and doesn't
  // overlap the centered sub-nav; roomier once there's space for it.
  return (
    <nav className="flex items-center gap-3 xl:gap-5">
      {NAV_ITEMS.map(({ href, label }) => {
        const active = isNavItemActive(href, pathname);
        return (
          <Link
            key={href}
            href={href}
            data-tour={`nav-${href}`}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'whitespace-nowrap text-sm font-medium underline-offset-8 transition-colors duration-150',
              'rounded-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white',
              active
                ? 'font-semibold underline decoration-coral decoration-[3px]'
                : 'hover:underline hover:decoration-white/60 hover:decoration-2'
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
