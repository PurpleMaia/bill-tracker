'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useAuth } from '@/hooks/contexts/auth-context';
import { data } from '@/lib/data-client';
import { loginHref } from '@/lib/auth/return-path';
import { JOINED_ORG_PATH, openJoinedOrg } from '@/lib/tenants/join-org';
import { toast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';

const ORG_DASHBOARD = JOINED_ORG_PATH;

/**
 * Accepts an org invite for someone who already has an account. The invite
 * email links to /register?invite=…, which forwards here when the invited
 * email is already registered. Signed out → log in and come back. Signed in →
 * join, then reload into the org's board (openJoinedOrg), so no client state
 * from before the join can leave them on the wrong page or org.
 */
export default function AcceptInvitePage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const { user, loading } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const here = `/invite/${encodeURIComponent(token)}`;

  useEffect(() => {
    if (loading || started.current) return;
    started.current = true;
    if (!user) {
      toast({ title: 'Log in to accept your invite', description: 'You already have an account. Log in and you will join the organization.' });
      router.replace(loginHref(here));
      return;
    }
    (async () => {
      try {
        const { tenantId } = await data.auth.acceptInvite(token);
        openJoinedOrg(tenantId); // reloads the page
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not accept the invite.');
      }
    })();
  }, [loading, user, token, here, router]);

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 p-4">
        <div className="w-full max-w-md rounded-lg bg-white p-8 text-center shadow">
          <AlertCircle className="mx-auto mb-3 h-8 w-8 text-red-600" />
          <h1 className="mb-2 text-xl font-semibold">Couldn&apos;t accept this invite</h1>
          <p className="mb-1 text-sm text-muted-foreground">{error}</p>
          {user && (
            <p className="mb-5 text-sm text-muted-foreground">
              You&apos;re signed in as <strong>{user.email}</strong>.
            </p>
          )}
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            {user && (
              <Button
                variant="outline"
                onClick={async () => {
                  // Not useAuth().logout: that navigates home, and this should
                  // come back here after signing in as the invited account.
                  await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
                  window.location.href = loginHref(here);
                }}
              >
                Sign in with another account
              </Button>
            )}
            <Button asChild>
              <Link href={ORG_DASHBOARD}>Go to your tracker</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 p-4">
      <div className="flex flex-col items-center gap-2">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        <p className="text-sm text-muted-foreground">Joining the organization…</p>
      </div>
    </div>
  );
}
