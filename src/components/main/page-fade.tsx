'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

/**
 * The fade between the pages signed-out visitors can open: /, /learn, Find Bills,
 * Community and login. Everything under the header fades out, then the next page
 * fades in. Pages mark what fades with `data-fades`; the styles are in globals.css.
 */

/** Matches the fade-out in globals.css. */
const FADE_OUT_MS = 150;

/** Fades this page out, then runs `go`. Without anything to fade it just goes. */
export function fadeOutThen(go: () => void) {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (calm || !document.querySelector('[data-fades]')) return go();
  const root = document.documentElement;
  root.dataset.pageFade = 'out';
  window.setTimeout(go, FADE_OUT_MS);
  // If the next page never arrives, don't leave this one blank.
  window.setTimeout(() => {
    if (root.dataset.pageFade === 'out') delete root.dataset.pageFade;
  }, 4000);
}

/** A click that should stay the browser's own: new tab, new window, download. */
export function isPlainClick(e: React.MouseEvent) {
  return !e.defaultPrevented && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0;
}

// Must run before the new page paints; on the server it does nothing.
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Fades the next page in once it arrives. Rendered once, in the root layout. */
export function PageFade() {
  const pathname = usePathname();
  const previous = useRef(pathname);

  useBeforePaint(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    const root = document.documentElement;
    if (root.dataset.pageFade === 'out') root.dataset.pageFade = 'in';
    else delete root.dataset.pageFade;
  }, [pathname]);

  return null;
}

/** A link between public pages. On the landing and Learn pages, a link to the page itself scrolls to the top. */
export function PublicLink({ href, onClick, ...props }: Omit<React.ComponentProps<typeof Link>, 'href'> & { href: string }) {
  const pathname = usePathname();
  const router = useRouter();

  return (
    <Link
      {...props}
      href={href}
      // Loads ahead so the fade has no gap. Not `/`: it answers differently once
      // signed in, and a saved copy would outlive the login.
      prefetch={href.startsWith('/#') || href === '/' ? undefined : true}
      onClick={(e) => {
        onClick?.(e);
        if (!isPlainClick(e)) return;
        if (pathname !== href) {
          e.preventDefault();
          fadeOutThen(() => router.push(href));
        } else if (href === '/' || href === '/learn') {
          e.preventDefault();
          window.scrollTo({ top: 0 });
        }
      }}
    />
  );
}
