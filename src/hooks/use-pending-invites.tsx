'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/hooks/contexts/auth-context';
import { data } from '@/lib/data-client';
import { openJoinedOrg } from '@/lib/tenants/join-org';
import { toast } from '@/hooks/use-toast';
import { ToastAction } from '@/components/ui/toast';
import type { PendingInvite } from '@/types/tenant';

/** sessionStorage: invite tokens already announced by toast this session. */
const ANNOUNCED_KEY = 'announcedInvites';

function readAnnounced(): Set<string> {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(ANNOUNCED_KEY) ?? '[]'));
  } catch {
    return new Set();
  }
}

function writeAnnounced(tokens: Set<string>): void {
  try {
    sessionStorage.setItem(ANNOUNCED_KEY, JSON.stringify(Array.from(tokens)));
  } catch {
    // Storage blocked: the toast may show again next load, which is harmless.
  }
}

/**
 * Org invites waiting for the signed-in user, however they got here — the
 * email link, logging in some other way, or a lost email. Drives the account
 * menu's notice. Each new invite is also announced once per session by a
 * toast with a Join button. Joining reloads into the org's board.
 */
export function usePendingInvites() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [invites, setInvites] = useState<PendingInvite[]>([]);
  // The invite being joined or declined right now.
  const [busyToken, setBusyToken] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!userId) {
      setInvites([]);
      return;
    }
    try {
      setInvites(await data.auth.pendingInvites());
    } catch (err) {
      console.warn('Could not load pending invites:', err);
    }
  }, [userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Pick up invites sent while the tab sat open.
  useEffect(() => {
    if (!userId) return;
    const onFocus = () => void refresh();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [userId, refresh]);

  const join = useCallback(async (invite: PendingInvite) => {
    setBusyToken(invite.token);
    try {
      const { tenantId } = await data.auth.acceptInvite(invite.token);
      openJoinedOrg(tenantId, invite.orgName); // reloads the page
    } catch (err) {
      setBusyToken(null);
      toast({
        title: `Couldn't join ${invite.orgName}`,
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'destructive',
      });
      void refresh();
    }
  }, [refresh]);

  const decline = useCallback(async (invite: PendingInvite) => {
    setBusyToken(invite.token);
    try {
      await data.auth.declineInvite(invite.token);
      setInvites((prev) => prev.filter((i) => i.token !== invite.token));
      toast({ title: 'Invite declined', description: `You won't join ${invite.orgName}.` });
    } catch {
      toast({ title: 'Could not decline the invite', description: 'Please try again.', variant: 'destructive' });
    } finally {
      setBusyToken(null);
    }
  }, []);

  // Announce each new invite once per session, with a one-click Join.
  const joinRef = useRef(join);
  joinRef.current = join;
  useEffect(() => {
    if (invites.length === 0) return;
    const announced = readAnnounced();
    const fresh = invites.filter((i) => !announced.has(i.token));
    if (fresh.length === 0) return;
    for (const invite of fresh) announced.add(invite.token);
    writeAnnounced(announced);
    const first = fresh[0];
    toast({
      title: `You're invited to join ${first.orgName}`,
      description:
        fresh.length > 1
          ? `You have ${fresh.length} organization invites. Find them all in your account menu.`
          : `${first.invitedBy} invited you. You can also find this in your account menu.`,
      duration: 15000,
      action: (
        <ToastAction altText={`Join ${first.orgName}`} onClick={() => void joinRef.current(first)}>
          Join
        </ToastAction>
      ),
    });
  }, [invites]);

  return { invites, busyToken, join, decline, refresh };
}
