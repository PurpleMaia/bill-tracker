'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { fadeOutThen, isPlainClick } from '@/components/main/page-fade';
import { setLoginIntent, type LoginIntent } from '@/lib/auth/login-intent';
import { loginHref } from '@/lib/auth/return-path';

interface LoginLinkProps extends Omit<React.ComponentProps<typeof Link>, 'href'> {
  /**
   * Where to land after logging in. Defaults to the current page, so the
   * visitor keeps their place; pass one when the prompt stands for a specific
   * destination (e.g. "Login to write a testimony" → the testimony page).
   */
  next?: string;
  /** What they were doing, so the login page names the bill and the app finishes it. */
  intent?: LoginIntent;
}

/**
 * A link to /login that returns here afterwards. Every logged-out prompt uses
 * this, styled by its parent: `<Button asChild><LoginLink>…</LoginLink></Button>`.
 *
 * The href is built from the pathname alone, because useSearchParams would force
 * a Suspense boundary on every page that renders a prompt. A plain click adds
 * the live query string (e.g. search filters) before navigating; a middle-click
 * or copied link still works, just without it.
 */
export function LoginLink({ next, intent, onClick, ...props }: LoginLinkProps) {
  const pathname = usePathname();
  const router = useRouter();

  return (
    <Link
      {...props}
      href={loginHref(next ?? pathname)}
      onClick={(e) => {
        onClick?.(e);
        // A plain login forgets any earlier one, so it can't act by surprise.
        if (!e.defaultPrevented) setLoginIntent(intent ?? null);
        if (!isPlainClick(e)) return;
        e.preventDefault();
        const target = loginHref(next ?? window.location.pathname + window.location.search);
        fadeOutThen(() => router.push(target));
      }}
    />
  );
}
