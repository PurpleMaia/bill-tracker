'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useBills } from '@/hooks/contexts/bills-context';
import { useTrackBill } from '@/hooks/use-track-bill';
import { takeLoginIntent } from '@/lib/auth/login-intent';

const AUTH_PAGES = ['/login', '/register', '/verify-email', '/reset-password'];

/** Tracks the bill someone pressed Track on before they were asked to log in. */
export function FinishAfterLogin() {
  const pathname = usePathname();
  const { user, loading, activeTenant, memberships } = useAuth();
  const { loadingBills } = useBills();
  const trackBill = useTrackBill();
  // The active org is picked just after the user is known; the bill goes on its board.
  const ready = !loading && !!user && !loadingBills && (memberships.length === 0 || !!activeTenant);

  useEffect(() => {
    if (!ready || AUTH_PAGES.some((page) => pathname.startsWith(page))) return;
    const intent = takeLoginIntent();
    // Writing and contacting finish on their own: login returns to that page.
    if (intent?.kind === 'track') void trackBill(intent.bill);
  }, [ready, pathname, trackBill]);

  return null;
}
