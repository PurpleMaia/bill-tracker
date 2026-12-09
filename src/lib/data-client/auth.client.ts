import { defineClient } from './define-client';
import {
  acceptInviteAction,
  declineInviteAction,
  forgotPasswordAction,
  listPendingInvitesAction,
} from '@/app/actions/auth';
import type { PendingInvite } from '@/types/tenant';

// ---- action arm (unwraps the result into a throw, like the fetch arm) ----

async function forgotPasswordViaAction(email: string): Promise<void> {
  const result = await forgotPasswordAction(email);
  if (!result.ok) throw new Error(result.error);
}

// ---- fetch arm (hits /api/auth/forgot-password) ----

async function forgotPasswordFetch(email: string): Promise<void> {
  const res = await fetch('/api/auth/forgot-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(typeof err.error === 'string' ? err.error : 'Could not send reset link');
  }
}

async function acceptInviteViaAction(token: string): Promise<{ tenantId: string }> {
  const result = await acceptInviteAction(token);
  if (!result.ok) throw new Error(result.error);
  return { tenantId: result.tenantId };
}

// ---- fetch arm (hits /api/invites/accept) ----

async function acceptInviteFetch(token: string): Promise<{ tenantId: string }> {
  const res = await fetch('/api/invites/accept', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof body.error === 'string' ? body.error : 'Could not accept the invite');
  return { tenantId: body.tenantId };
}

async function listPendingInvitesFetch(): Promise<PendingInvite[]> {
  const res = await fetch('/api/invites/pending');
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof body.error === 'string' ? body.error : 'Could not load invites');
  return body.invites ?? [];
}

async function declineInviteFetch(token: string): Promise<void> {
  const res = await fetch('/api/invites/decline', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(typeof body.error === 'string' ? body.error : 'Could not decline the invite');
  }
}

export const authClient = defineClient('auth', {
  forgotPassword: { action: forgotPasswordViaAction, fetch: forgotPasswordFetch },
  acceptInvite: { action: acceptInviteViaAction, fetch: acceptInviteFetch },
  pendingInvites: { action: listPendingInvitesAction, fetch: listPendingInvitesFetch },
  declineInvite: { action: declineInviteAction, fetch: declineInviteFetch },
});
