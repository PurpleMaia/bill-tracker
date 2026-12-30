'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useBills } from '@/hooks/contexts/bills-context';
import { useFollowOrg } from '@/hooks/use-community';
import { toast } from '@/hooks/use-toast';
import { useTrackBill } from '@/hooks/use-track-bill';
import { takeLoginIntent } from '@/lib/auth/login-intent';

const AUTH_PAGES = ['/login', '/register', '/verify-email', '/reset-password'];

/** Finishes the Track or Follow someone pressed before they were asked to log in. */
export function FinishAfterLogin() {
  const pathname = usePathname();
  const { user, loading, activeTenant, memberships } = useAuth();
  const { loadingBills } = useBills();
  const trackBill = useTrackBill();
  const followOrg = useFollowOrg();
  // The active org is picked just after the user is known; the bill goes on its board.
  const ready = !loading && !!user && !loadingBills && (memberships.length === 0 || !!activeTenant);

  useEffect(() => {
    if (!ready || AUTH_PAGES.some((page) => pathname.startsWith(page))) return;
    const intent = takeLoginIntent();
    // Writing and contacting finish on their own: login returns to that page.
    if (intent?.kind === 'track') void trackBill(intent.bill);
    if (intent?.kind === 'follow') {
      void followOrg(intent.org, true).then((worked) => {
        if (worked) toast({ title: `You’re following ${intent.org.name}` });
      });
    }
  }, [ready, pathname, trackBill, followOrg]);

  return null;
}
