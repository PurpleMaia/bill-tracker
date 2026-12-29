import { useEffect, useRef } from 'react';

/**
 * True for the first set of content a page shows, so it can rise into place with
 * the rest of the page. Any later set (another filter) only fades. `key` names the
 * set on screen; null while it loads. Key the element by it too.
 */
export function useFirstArrival(key: string | null): boolean {
  const first = useRef<string | null>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (key === null) return;
    if (first.current === null) first.current = key;
    else if (first.current !== key) moved.current = true;
  }, [key]);
  return !moved.current && (first.current === null || first.current === key);
}
