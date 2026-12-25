import { useEffect, useRef, useState } from 'react';

const WAIT_MS = 150;
const HOLD_MS = 300;

/**
 * Keeps a skeleton from flickering. The skeleton itself fades in only after
 * WAIT_MS (see Bone's `animate-bone-in`), so a fast load shows none; once it
 * has shown, this holds it for at least HOLD_MS before the content replaces it.
 */
export function useHeldLoading(loading: boolean): boolean {
  const [held, setHeld] = useState(false);
  const startedAt = useRef<number | null>(null);

  useEffect(() => {
    if (loading) {
      startedAt.current = Date.now();
      setHeld(true);
      return;
    }
    if (startedAt.current === null) return;
    const elapsed = Date.now() - startedAt.current;
    startedAt.current = null;
    if (elapsed < WAIT_MS) {
      setHeld(false);
      return;
    }
    const timer = setTimeout(() => setHeld(false), Math.max(0, WAIT_MS + HOLD_MS - elapsed));
    return () => clearTimeout(timer);
  }, [loading]);

  return loading || held;
}
