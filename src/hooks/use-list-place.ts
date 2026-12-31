'use client';

import { useCallback, useLayoutEffect, useRef } from 'react';
import { findScrollParent } from '@/components/main/scroll-to-top-button';

/** Where someone was in a Community list when they opened a board from it. */
interface Place {
  board: string;
  /** The list's address, with what was typed in its search. */
  list: string;
  top: number;
}

/** Long enough for the list to come back; after that a visit starts at the top. */
const RETURN_MS = 5000;

let place: Place | null = null;
let returningAt = 0;

const here = () => window.location.pathname + window.location.search;

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => { returningAt = Date.now(); });
}

/** The list the board at `path` was opened from, or null when it was opened some other way. */
export function listBefore(path: string): string | null {
  return place?.board === path ? place.list : null;
}

/** Going back to the list by a link: open it where it was left, as the browser's Back does. */
export function returnToList() {
  returningAt = Date.now();
}

/**
 * For a list of links to boards: remembers the scroll position when one is
 * opened, and goes back to it on return. Put the result on the list's wrapper;
 * `ready` is when its rows are on screen.
 */
export function useListPlace(ready: boolean) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!ready || !place || place.list !== here() || Date.now() - returningAt > RETURN_MS) return;
    returningAt = 0;
    findScrollParent(ref.current)?.scrollTo({ top: place.top, behavior: 'instant' });
  }, [ready]);

  const onClickCapture = useCallback((e: React.MouseEvent) => {
    const link = (e.target as HTMLElement).closest('a');
    if (!link || link.origin !== window.location.origin) return;
    place = { board: link.pathname, list: here(), top: findScrollParent(ref.current)?.scrollTop ?? 0 };
  }, []);

  return { ref, onClickCapture };
}
