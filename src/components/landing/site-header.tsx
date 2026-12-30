'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/core/utils';
import { useAuth } from '@/hooks/contexts/auth-context';
import { LoginLink } from '@/components/auth/login-link';
import { HEADER_BAR, HEADER_LINK, HEADER_LINK_CURRENT, HEADER_LINK_IDLE } from '@/components/main/header-style';
import { PublicLink } from '@/components/main/page-fade';
import styles from './landing.module.css';

const LINKS = [
  { href: '/find-bills', label: 'Find Bills' },
  { href: '/community', label: 'Community' },
  { href: '/learn', label: 'Learn' },
] as const;

/** The bar's height from 768px up, its olive line included. */
const HEADER_HEIGHT = 75;

const CTA =
  'flex h-10 items-center whitespace-nowrap rounded px-3.5 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white md:px-4';

function NavLinks({ className }: { className?: string }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const look = (current: boolean) => cn(HEADER_LINK, 'font-medium', className, current ? HEADER_LINK_CURRENT : HEADER_LINK_IDLE);

  return (
    <>
      {LINKS.map(({ href, label }) => {
        // Community's own pages (each organization's board) count as Community.
        const current = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <PublicLink key={href} href={href} aria-current={current ? 'page' : undefined} className={look(current)}>
            {label}
          </PublicLink>
        );
      })}
      {user ? null : pathname === '/login' ? (
        // Not a link here: it would drop the page they were on their way to.
        <span aria-current="page" className={look(true)}>
          Log in
        </span>
      ) : (
        <LoginLink className={cn(look(false), 'underline decoration-white/70')}>Log in</LoginLink>
      )}
    </>
  );
}

/**
 * The header signed-out visitors see everywhere: /, /learn, Find Bills, Community
 * and login. Signed-in people only meet it on Learn, where they get a way back to
 * their tracker instead of the beta button. It stays at the top as you scroll.
 * `stepAsideFor` is the id of a section with its own sticky bar: the header fades
 * out while that section is behind it.
 */
export function SiteHeader({ stepAsideFor }: { stepAsideFor?: string }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const [aside, setAside] = useState(false);

  useEffect(() => {
    if (!stepAsideFor) return;
    const update = () => {
      const section = document.getElementById(stepAsideFor)?.getBoundingClientRect();
      if (section) setAside(section.top <= HEADER_HEIGHT && section.bottom > HEADER_HEIGHT);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [stepAsideFor]);

  const beta = { className: cn(CTA, 'bg-alaea hover:bg-alaea-700'), children: 'Join the beta' };

  return (
    <header data-aside={aside} className={cn(HEADER_BAR, 'flex shrink-0 items-center justify-between gap-3', styles.header)}>
      <PublicLink
        href="/"
        className="flex items-center gap-2 rounded-md font-display text-[17px] font-extrabold leading-5 tracking-[-0.01em] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white md:text-xl"
      >
        <span className="flex h-10 w-10 shrink-0 rounded-lg bg-paper-raised p-1">
          {/* eslint-disable-next-line @next/next/no-img-element -- tiny static asset, no optimization needed */}
          <img src="/brand/foodplus-olive.svg" alt="" className="h-full w-full" />
        </span>
        Hawaiʻi Bill Tracker
      </PublicLink>
      <nav aria-label="Main" className="flex items-center gap-5">
        <span className="hidden items-center gap-5 md:flex">
          <NavLinks className="text-sm" />
        </span>
        {user ? (
          <Link href="/tracker" className={cn(CTA, 'bg-paper-raised text-ulu hover:bg-ulu-100')}>
            Your Tracker
          </Link>
        ) : pathname === '/' || pathname === '/learn' ? (
          // The form closes these two pages; from anywhere else, go to the landing page's.
          <a href="#beta" {...beta} />
        ) : (
          <PublicLink href="/#beta" {...beta} />
        )}
      </nav>
    </header>
  );
}

/** The same links on phones: one row under the header. */
export function SiteNavRow() {
  return (
    <nav aria-label="Main" className="flex shrink-0 justify-between gap-x-3 bg-primary px-3 pb-1 sm:justify-start sm:gap-x-8 md:hidden">
      <NavLinks className="py-2.5" />
    </nav>
  );
}
