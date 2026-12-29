'use client';

import { useEffect } from 'react';
import { setLoginIntent } from '@/lib/auth/login-intent';
import { loginHref } from '@/lib/auth/return-path';

/**
 * Sends the visitor to log in, keeping this page's full address to return to.
 * A full load on purpose: after a session expires, the browser still believes it
 * is signed in, and the login page would bounce it straight back here.
 */
export function SendToLogin() {
  useEffect(() => {
    // Forget a bill they pressed Track on earlier, or logging in here would track it.
    setLoginIntent(null);
    window.location.replace(loginHref(window.location.pathname + window.location.search));
  }, []);

  return (
    <p role="status" className="p-8 text-center text-ink-muted">
      Taking you to log in…
    </p>
  );
}
