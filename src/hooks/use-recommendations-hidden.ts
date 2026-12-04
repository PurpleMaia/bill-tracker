'use client';

import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'recommendationsHidden';

/**
 * Whether the viewer collapsed Find Bills' "Recommended for you" section.
 * A per-browser convenience, so it lives in localStorage (no account needed).
 * Starts shown and reads storage after mount, so server and first client
 * render agree; every storage access is guarded (private mode, blocked data).
 */
export function useRecommendationsHidden(): [boolean, (hidden: boolean) => void] {
  const [hidden, setHiddenState] = useState(false);

  useEffect(() => {
    try {
      setHiddenState(window.localStorage.getItem(STORAGE_KEY) === '1');
    } catch {
      // Storage unavailable: stay shown.
    }
  }, []);

  const setHidden = useCallback((next: boolean) => {
    setHiddenState(next);
    try {
      if (next) window.localStorage.setItem(STORAGE_KEY, '1');
      else window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore write failures; the choice still holds for this visit.
    }
  }, []);

  return [hidden, setHidden];
}
