'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Compass, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/core/utils';
import { RISE_IN } from '@/lib/core/motion';
import { placeCard, type Box } from '@/lib/tour/place-card';
import { onStepPage, pageTourForPath, type PageTour } from '@/lib/tour/page-tours';
import { TOUR_END_EVENT, TOUR_OPEN_EVENT, emphasisSegments } from '@/lib/tour/welcome-tour';

const SPOT_PAD = 6;
const CARD_WIDTH = 340;
/** How long a step waits for its target (after its page has loaded) before it's skipped. */
const TARGET_WAIT_MS = 2500;

function hasSeen(key: string): boolean {
  try {
    return localStorage.getItem(key) !== null;
  } catch {
    // Storage blocked: treat as seen so we never nag on every page load.
    return true;
  }
}

function markSeen(key: string) {
  try {
    localStorage.setItem(key, 'done');
  } catch {
    /* storage unavailable — nothing to persist */
  }
}

/** First element for a target that is actually rendered (some exist twice, e.g. desktop and mobile sub-navs). */
function findTarget(target: string): HTMLElement | null {
  const nodes = document.querySelectorAll<HTMLElement>(`[data-page-tour="${target}"]`);
  for (const node of Array.from(nodes)) {
    const r = node.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return node;
  }
  return null;
}

/** Another dialog (interest picker, bill details) is up; a tour must not stack on it. */
function otherDialogOpen(): boolean {
  return document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]') !== null;
}

/**
 * Opt-in tours of the Tracker, Take Action, and Community pages. On a first
 * visit a small chip offers the tour; nothing opens unless the user asks, so
 * the app stays theirs to explore. Taking the tour or dismissing the chip
 * retires it. The tour dims the page and spotlights the few things people miss.
 * Mounted in the main layout so a tour can walk across pages (Testimony →
 * Contact Legislators). The chip waits out the welcome tour and other dialogs,
 * and appears only once its page has rendered what the tour describes.
 */
export function PageTours() {
  const pathname = usePathname();
  const router = useRouter();
  const [tour, setTour] = useState<PageTour | null>(null);
  // The tour the chip is offering on this page, before the user takes it.
  const [offer, setOffer] = useState<PageTour | null>(null);
  const [index, setIndex] = useState(0);
  // +1 / -1: which way to skip a step whose target never shows up.
  const [direction, setDirection] = useState<1 | -1>(1);
  const [box, setBox] = useState<Box | null>(null);
  const [cardHeight, setCardHeight] = useState(200);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  // The page the welcome tour ended on: it just explained it, so don't pile on there.
  const [quietPath, setQuietPath] = useState<string | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const open = () => setWelcomeOpen(true);
    const end = () => {
      setWelcomeOpen(false);
      setQuietPath(window.location.pathname);
    };
    window.addEventListener(TOUR_OPEN_EVENT, open);
    window.addEventListener(TOUR_END_EVENT, end);
    return () => {
      window.removeEventListener(TOUR_OPEN_EVENT, open);
      window.removeEventListener(TOUR_END_EVENT, end);
    };
  }, []);

  useEffect(() => {
    if (quietPath && pathname !== quietPath) setQuietPath(null);
  }, [pathname, quietPath]);

  const close = useCallback(() => {
    if (tour) markSeen(tour.storageKey);
    setTour(null);
    setBox(null);
  }, [tour]);

  const start = useCallback((next: PageTour) => {
    setOffer(null);
    setIndex(0);
    setDirection(1);
    setTour(next);
  }, []);

  const dismissOffer = useCallback(() => {
    if (offer) markSeen(offer.storageKey);
    setOffer(null);
  }, [offer]);

  // Offer the page's tour once its page has rendered the ready target and
  // nothing else is on screen. Polls because pages load data (and compile, in
  // dev) at their own pace.
  const pageTour = pageTourForPath(pathname);
  useEffect(() => {
    if (tour || offer || welcomeOpen || !pageTour || quietPath === pathname || hasSeen(pageTour.storageKey)) return;
    const poll = window.setInterval(() => {
      if (findTarget(pageTour.readyTarget) && !otherDialogOpen()) {
        window.clearInterval(poll);
        setOffer(pageTour);
      }
    }, 400);
    return () => window.clearInterval(poll);
  }, [tour, offer, welcomeOpen, pageTour, pathname, quietPath]);

  // Leaving the tour's section (nav link, browser Back) ends the tour, and
  // withdraws an untaken offer (it comes back next visit).
  useEffect(() => {
    const here = pageTourForPath(pathname)?.id;
    if (tour && here !== tour.id) close();
    if (offer && here !== offer.id) setOffer(null);
  }, [pathname, tour, offer, close]);

  // Announce the tour like the welcome tour does, so the interest picker waits for it.
  const open = tour !== null;
  useEffect(() => {
    if (!open) return;
    window.dispatchEvent(new Event(TOUR_OPEN_EVENT));
    return () => {
      window.dispatchEvent(new Event(TOUR_END_EVENT));
    };
  }, [open]);

  const step = tour ? tour.steps[index] : null;
  const isFirst = index === 0;
  const isLast = tour ? index === tour.steps.length - 1 : false;

  const go = useCallback(
    (next: number) => {
      if (!tour) return;
      if (next < 0) return;
      if (next >= tour.steps.length) {
        close();
        return;
      }
      setDirection(next < index ? -1 : 1);
      setBox(null);
      setIndex(next);
    },
    [tour, index, close],
  );

  // Walk to the step's page when it lives on another one.
  useEffect(() => {
    if (step && !onStepPage(step, pathname)) router.push(step.path!);
  }, [step, pathname, router]);

  // Bring the target into view, then follow it every frame (only committing
  // changes): the board scrolls, and content loads in late. A target that
  // never appears is skipped in the direction the user was going.
  useLayoutEffect(() => {
    if (!step || !onStepPage(step, pathname)) return;
    let raf = 0;
    let last = '';
    let scrolled = false;
    const giveUp = window.setTimeout(() => {
      if (!findTarget(step.target)) {
        // Nothing left to skip to going back: end rather than loop.
        if (direction === -1 && index === 0) close();
        else go(index + direction);
      }
    }, TARGET_WAIT_MS);
    const tick = () => {
      const el = findTarget(step.target);
      if (el) {
        if (!scrolled) {
          el.scrollIntoView({ block: 'center', inline: 'nearest' });
          scrolled = true;
        }
        const r = el.getBoundingClientRect();
        const key = [r.top, r.left, r.width, r.height, window.innerWidth, window.innerHeight].join('|');
        if (key !== last) {
          last = key;
          setBox({ top: r.top, left: r.left, width: r.width, height: r.height });
          setViewport({ width: window.innerWidth, height: window.innerHeight });
        }
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(giveUp);
    };
    // go/close/direction are read when the timer fires; re-running on their
    // identity would restart the wait.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, pathname]);

  // The card's height changes with its copy; placement needs the real one.
  useLayoutEffect(() => {
    if (cardRef.current) setCardHeight(cardRef.current.offsetHeight);
  }, [step, box]);

  const cardWidth = Math.min(CARD_WIDTH, (viewport.width || CARD_WIDTH + 24) - 24);
  const cardPos = useMemo(() => {
    if (!box || viewport.width === 0) return null;
    return placeCard(
      { top: box.top - SPOT_PAD, left: box.left - SPOT_PAD, width: box.width + SPOT_PAD * 2, height: box.height + SPOT_PAD * 2 },
      { width: cardWidth, height: cardHeight },
      viewport,
    );
  }, [box, viewport, cardWidth, cardHeight]);

  if (offer && !tour && !welcomeOpen) {
    return (
      // Bottom-right on desktop, bottom-center on phones; under every dialog.
      <div
        role="region"
        aria-label="Page tour"
        className={cn(
          'fixed inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-floating flex justify-center px-4 md:inset-x-auto md:right-6 md:bottom-6',
          // Clear of the phase bar under the board.
          offer.id === 'tracker' && 'max-md:bottom-[calc(5rem+env(safe-area-inset-bottom))]',
          RISE_IN,
        )}
      >
        <div className="flex items-center gap-1 rounded-full bg-primary py-1 pl-1 pr-1 text-sm text-primary-foreground shadow-lg">
          <button
            type="button"
            onClick={() => start(offer)}
            className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 font-medium hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <Compass className="h-4 w-4" aria-hidden="true" />
            New here? Take a quick tour
          </button>
          <button
            type="button"
            onClick={dismissOffer}
            aria-label="Dismiss tour"
            title="Dismiss"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  if (!tour || !step) return null;

  return (
    <DialogPrimitive.Root open onOpenChange={(next) => !next && close()}>
      <DialogPrimitive.Portal>
        {/* Blocks the page without dismissing the tour; dims it until the spotlight lands. */}
        <DialogPrimitive.Overlay className={cn('fixed inset-0 z-spotlight', !box && 'bg-black/55')} />

        {box && (
          <div
            aria-hidden
            className="pointer-events-none fixed z-spotlight rounded-lg ring-2 ring-white transition-all duration-200 motion-reduce:transition-none"
            style={{
              top: box.top - SPOT_PAD,
              left: box.left - SPOT_PAD,
              width: box.width + SPOT_PAD * 2,
              height: box.height + SPOT_PAD * 2,
              boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.55)',
            }}
          />
        )}

        <DialogPrimitive.Content
          ref={cardRef}
          onPointerDownOutside={(e) => e.preventDefault()}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            cardRef.current?.querySelector<HTMLElement>('[data-tour-next]')?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') go(index + 1);
            else if (e.key === 'ArrowLeft') go(index - 1);
          }}
          className={cn(
            'fixed z-spotlight-card max-h-[90dvh] overflow-y-auto rounded-lg border bg-background p-4 text-foreground shadow-xl outline-none',
            !cardPos && 'invisible',
          )}
          style={{ width: cardWidth, top: cardPos?.top ?? 0, left: cardPos?.left ?? 0 }}
        >
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {index + 1} of {tour.steps.length}
          </p>
          <DialogPrimitive.Title className="mt-1 text-base font-semibold">{step.title}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            {emphasisSegments(step.body).map((seg, i) =>
              seg.strong ? (
                <strong key={i} className="font-semibold text-foreground">
                  {seg.text}
                </strong>
              ) : (
                <span key={i}>{seg.text}</span>
              ),
            )}
          </DialogPrimitive.Description>

          <div className="mt-4 flex items-center justify-between gap-2">
            <Button variant="ghost" size="sm" onClick={close} className="text-muted-foreground">
              {isLast ? 'Close' : 'Skip tour'}
            </Button>
            <div className="flex gap-2">
              {!isFirst && (
                <Button variant="outline" size="sm" onClick={() => go(index - 1)}>
                  Back
                </Button>
              )}
              <Button data-tour-next size="sm" onClick={() => go(index + 1)}>
                {isLast ? 'Got it' : 'Next'}
              </Button>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
