'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/core/utils';

// Must run before the page paints; on the server it does nothing.
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Fades its content in the first time it is scrolled to. Only content still below
 * the screen is ever hidden, so nothing blinks on arrival and the page is whole
 * without JavaScript. It changes opacity alone: screen readers and find-in-page
 * reach the content either way.
 */
export function FadeIn({ className, children }: { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'still' | 'waiting' | 'shown'>('still');

  useBeforePaint(() => {
    const element = ref.current;
    if (!element || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (element.getBoundingClientRect().top < window.innerHeight) return;
    setState('waiting');
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setState('shown');
        observer.disconnect();
      },
      // Well up the screen, so the fade is seen and not over at the edge.
      { rootMargin: '0px 0px -30% 0px' }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={cn(
        className,
        state === 'waiting' && 'opacity-0 motion-reduce:opacity-100 print:opacity-100',
        state === 'shown' && 'transition-opacity delay-200 [transition-duration:750ms] ease-in-out motion-reduce:transition-none'
      )}
    >
      {children}
    </div>
  );
}
