'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface ScrollToTopButtonProps {
  /**
   * The element that scrolls. Omit to use the nearest scrolling ancestor of
   * where this button is rendered.
   */
  scrollRef?: React.RefObject<HTMLElement | null>;
  /** Accessible name, e.g. "Scroll back to search". */
  label: string;
  /** Scroll distance (px) past which the button appears. */
  threshold?: number;
}

/** Nearest ancestor whose overflow-y lets it scroll. */
export function findScrollParent(node: HTMLElement | null): HTMLElement | null {
  let el = node?.parentElement ?? null;
  while (el) {
    const { overflowY } = getComputedStyle(el);
    if (overflowY === 'auto' || overflowY === 'scroll') return el;
    el = el.parentElement;
  }
  return null;
}

/**
 * Floating "back to top" button for long scrolling pages. Appears once the
 * page has scrolled past `threshold`. `fixed`, so it pins to the bottom of the
 * viewport: the corner on wide screens, the middle on narrower ones, where the
 * corner is where cards keep their buttons. Always clear of the iOS home indicator, under header chrome in
 * stacking order (z-floating).
 */
export function ScrollToTopButton({ scrollRef, label, threshold = 400 }: ScrollToTopButtonProps) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    setTarget(scrollRef?.current ?? findScrollParent(anchorRef.current));
  }, [scrollRef]);

  useEffect(() => {
    if (!target) return;
    let last = target.scrollTop;
    const onScroll = () => {
      const top = target.scrollTop;
      const up = top < last;
      last = top;
      // Phones have no spare corner, so there it only comes with a scroll up:
      // it would sit on what is being read. Elsewhere it stays.
      setShow(top > threshold && (up || window.innerWidth >= 768));
    };
    target.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => target.removeEventListener('scroll', onScroll);
  }, [target, threshold]);

  return (
    <>
      {/* Locates the scroll container when no scrollRef is given. */}
      <span ref={anchorRef} aria-hidden="true" className="hidden" />
      {show && (
        <Button
          size="icon"
          variant="secondary"
          onClick={() => target?.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label={label}
          // Light teal, so a helper never competes with the page's own buttons.
          className="fixed bottom-[max(1.5rem,calc(env(safe-area-inset-bottom)+1rem))] left-1/2 z-floating -translate-x-1/2 h-11 w-11 rounded-full border border-primary/20 shadow-lg hover:bg-secondary hover:brightness-95 md:bottom-6 min-[1400px]:left-auto min-[1400px]:right-6 min-[1400px]:translate-x-0"
        >
          <ArrowUp className="h-5 w-5" aria-hidden="true" />
        </Button>
      )}
    </>
  );
}
