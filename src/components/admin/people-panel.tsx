'use client';

import { useState } from 'react';
import { removeMemberFromOrg, updateUserRole } from '@/app/actions/admin';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button, buttonVariants } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useHeldLoading } from '@/hooks/use-held-loading';
import type { AdminData } from '@/hooks/use-query-admin';
import { toast } from '@/hooks/use-toast';
import { cn, formatRelativeDate } from '@/lib/core/utils';
import { currentTrackers, expiresIn, onlyTrackedBy, openInvites, type InviteState, type OrgInvite } from '@/lib/tenants/org-people';
import type { PendingUser } from '@/types/admin';
import { LIST, ListBones, LoadError, plural, TEXT_BUTTON } from './admin-parts';

const ROLE_NAMES: Record<string, string> = { admin: 'Admin', worker: 'Worker' };

/** Everyone in the organization, then everyone asked to join it. */
export function PeoplePanel({ admin, orgName, onShowBills }: {
  admin: AdminData;
  orgName: string;
  onShowBills: (userId: string) => void;
}) {
  const { user } = useAuth();
  const { tenantId, people, invites, bills, refresh } = admin;
  const showBones = useHeldLoading(people.isPending || invites.isPending);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [removing, setRemoving] = useState<PendingUser | null>(null);
  const [cancelling, setCancelling] = useState<OrgInvite | null>(null);

  if (people.isError) return <LoadError what="Your people" onRetry={() => people.refetch()} />;
  if (showBones || !people.data) return <div aria-busy="true"><ListBones /></div>;

  const billCount = (userId: string) => bills.data?.filter((b) => currentTrackers(b).some((p) => p.id === userId)).length;
  const now = new Date();
  const open = openInvites(invites.data ?? [], people.data.map((p) => p.email), now);

  /** Runs one change, says how it went, and reads the lists again. */
  const run = async (id: string, change: () => Promise<{ success: boolean; error?: string }>, done: string, failed: string) => {
    setBusyId(id);
    const result = await change().catch(() => ({ success: false, error: undefined }));
    toast(result.success
      ? { title: done }
      : { title: failed, description: result.error ?? 'Please try again.', variant: 'destructive' });
    await refresh();
    setBusyId(null);
  };

  const changeRole = (person: PendingUser, role: string) =>
    run(person.id, () => updateUserRole(person.id, role, tenantId),
      `${person.username} is now ${role === 'admin' ? 'an admin' : 'a worker'}`, `${person.username}’s role wasn’t changed`);

  const remove = (person: PendingUser) =>
    run(person.id, () => removeMemberFromOrg(person.id, tenantId),
      `${person.username} was removed from ${orgName}`, `${person.username} wasn’t removed`);

  const cancelInvite = (invite: OrgInvite) =>
    run(invite.id, async () => ({ success: (await fetch(`/api/tenants/${tenantId}/invites/${invite.id}`, { method: 'DELETE' })).ok }),
      `The invite to ${invite.email} was cancelled`, 'The invite wasn’t cancelled');

  const inviteAgain = (invite: OrgInvite) =>
    run(invite.id, async () => {
      const res = await fetch(`/api/tenants/${tenantId}/invite`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: invite.email }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body.emailSent === false) return { success: false, error: 'A new link was made, but the email didn’t send. Copy the link and share it yourself.' };
      return { success: res.ok, error: body.error };
    }, `A new invite was sent to ${invite.email}`, 'The email wasn’t sent');

  const copyLink = async (invite: OrgInvite) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/register?invite=${invite.token}`);
      toast({ title: 'Link copied', description: `It works only for ${invite.email}.` });
    } catch {
      toast({ title: 'The link wasn’t copied', description: 'Your browser blocked it. Please try again.', variant: 'destructive' });
    }
  };

  const left = removing && bills.data ? onlyTrackedBy(bills.data, removing.id).length : 0;

  return (
    <div className="space-y-8">
      <section>
        <p className="mb-3 text-[15px] leading-[22px] text-ink-muted">
          Admins move bills between stages, assign them and manage people. Workers track bills, and an admin approves the moves they ask for.
        </p>
        <ul className={LIST}>
          {people.data.map((person) => {
            const you = person.id === user?.id;
            const n = billCount(person.id);
            const role = person.role ?? 'worker';
            return (
              <li key={person.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3 md:grid-cols-[minmax(0,1fr)_88px_128px_88px] md:px-5">
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-bold leading-[22px]">{person.username}{you && <span className="font-normal text-ink-muted"> (you)</span>}</p>
                  <p className="truncate text-sm leading-5 text-ink-muted">{person.email}</p>
                </div>
                <div className="max-md:order-3 md:text-right">
                  {n === undefined ? null : n === 0
                    ? <span className="text-sm text-ink-muted">No bills</span>
                    : <button type="button" className={TEXT_BUTTON} onClick={() => onShowBills(person.id)} aria-label={`Show ${person.username}’s ${plural(n, 'bill')}`}>{plural(n, 'bill')}</button>}
                </div>
                {you ? (
                  <p className="px-3 text-sm font-semibold max-md:px-0">{ROLE_NAMES[role]}</p>
                ) : (
                  <Select value={role} onValueChange={(v) => changeRole(person, v)} disabled={busyId === person.id}>
                    <SelectTrigger aria-label={`${person.username}’s role`} className="h-10 w-32 border-rule-strong bg-paper-raised font-semibold md:h-9"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="worker">Worker</SelectItem>
                      <SelectItem value="admin">Admin</SelectItem>
                    </SelectContent>
                  </Select>
                )}
                <div className="text-right max-md:order-4">
                  {!you && (
                    <button type="button" className={cn(TEXT_BUTTON, 'text-lehua')} disabled={busyId === person.id} onClick={() => setRemoving(person)} aria-label={`Remove ${person.username}`}>Remove</button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {invites.isError ? (
        <LoadError what="Invites" onRetry={() => invites.refetch()} />
      ) : open.length > 0 && (
        <section>
          <h2 className="mb-2 font-display text-lg font-bold">Invited</h2>
          <ul className={LIST}>
            {open.map((invite) => (
              <li key={invite.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-3 md:px-5">
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-bold leading-[22px]">{invite.email}</p>
                  <p className="text-sm leading-5 text-ink-muted">
                    <InviteLine invite={invite} now={now} />
                  </p>
                </div>
                <div className="flex items-center gap-5">
                  {invite.state === 'waiting' ? (
                    <>
                      <button type="button" className={TEXT_BUTTON} onClick={() => copyLink(invite)} aria-label={`Copy the invite link for ${invite.email}`}>Copy link</button>
                      <button type="button" className={cn(TEXT_BUTTON, 'text-lehua')} disabled={busyId === invite.id} onClick={() => setCancelling(invite)} aria-label={`Cancel the invite to ${invite.email}`}>Cancel</button>
                    </>
                  ) : (
                    <Button variant="outline" size="sm" className="max-md:h-10" disabled={busyId === invite.id} onClick={() => inviteAgain(invite)} aria-label={`Invite ${invite.email} again`}>Invite again</Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <AlertDialog open={removing !== null} onOpenChange={(next) => { if (!next) setRemoving(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removing?.username} from {orgName}?</AlertDialogTitle>
            <AlertDialogDescription>
              They lose access to this organization but keep their account. The bills they track stay on the board
              {left > 0 && `, and ${left === 1 ? 'the one' : `the ${left}`} no one else has will be listed first under Bills`}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep them</AlertDialogCancel>
            <AlertDialogAction className={buttonVariants({ variant: 'destructive' })} onClick={() => removing && remove(removing)}>Remove</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={cancelling !== null} onOpenChange={(next) => { if (!next) setCancelling(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel the invite to {cancelling?.email}?</AlertDialogTitle>
            <AlertDialogDescription>Their link stops working. You can invite them again later.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction className={buttonVariants({ variant: 'destructive' })} onClick={() => cancelling && cancelInvite(cancelling)}>Cancel invite</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function InviteLine({ invite, now }: { invite: OrgInvite & { state: InviteState }; now: Date }) {
  if (invite.state === 'declined') return <>Declined</>;
  if (invite.state === 'expired') return <>Expired before they joined</>;
  return <>Invited by {invite.invited_by_username} {formatRelativeDate(invite.created_at, now).toLowerCase()}, {expiresIn(invite.expires_at, now)}</>;
}
