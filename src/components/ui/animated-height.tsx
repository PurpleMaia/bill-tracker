'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Smoothly animates its own height whenever its content grows or shrinks
 * (e.g. an AI summary replacing a shorter description), so the surrounding
 * card resizes instead of jumping.
 *
 * The outer box always holds an explicit pixel height; a ResizeObserver on the
 * content updates it, and the CSS transition does the rest. Styles are written
 * to the DOM directly (not React state) so the new height lands before the next
 * paint, with no frame of overflow. Overflow is clipped only while a transition
 * runs, so focus rings and the like aren't cut off at rest.
 */
export function AnimatedHeight({
  children,
  className,
  durationMs = 500,
}: {
  children: ReactNode;
  className?: string;
  durationMs?: number;
}) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner || typeof ResizeObserver === 'undefined') return;

    let last = inner.offsetHeight;
    outer.style.height = `${last}px`;

    const observer = new ResizeObserver(() => {
      const next = inner.offsetHeight;
      if (next === last) return;
      last = next;
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reduce) {
        outer.style.transition = 'none';
        outer.style.height = `${next}px`;
        return;
      }
      outer.style.overflow = 'hidden';
      outer.style.transition = `height ${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`;
      outer.style.height = `${next}px`;
    });

    const onEnd = (e: TransitionEvent) => {
      if (e.target === outer && e.propertyName === 'height') outer.style.overflow = '';
    };

    outer.addEventListener('transitionend', onEnd);
    observer.observe(inner);
    return () => {
      observer.disconnect();
      outer.removeEventListener('transitionend', onEnd);
    };
  }, [durationMs]);

  return (
    <div ref={outerRef} className={className}>
      <div ref={innerRef} className="flow-root">{children}</div>
    </div>
  );
}
