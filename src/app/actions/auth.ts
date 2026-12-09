'use server';

import { headers } from 'next/headers';
import { requestPasswordReset } from '@/db/queries/password-reset';
import { forgotPasswordSchema } from '@/lib/auth/validators';
import { limitFixedWindow } from '@/lib/core/ratelimit-memory';
import { getClientIp } from '@/lib/core/client-ip';
import { FORGOT_PASSWORD_RATE_LIMIT } from '@/lib/auth/rate-limits';
import { requireSession } from '@/lib/auth/auth-guards';
import {
  acceptInviteForUser,
  declineInviteForUser,
  listPendingInvitesForUser,
} from '@/db/queries/tenants';
import type { PendingInvite } from '@/types/tenant';

/**
 * Server-action arm for data.auth.forgotPassword.
 *
 * Returns a result rather than throwing: Next.js redacts thrown server-action
 * messages in production, and the user needs to see "too many requests" or a
 * validation error. auth.client.ts unwraps it into a throw, matching the fetch
 * arm. Like the route, it answers identically whether or not the account exists.
 */
export async function forgotPasswordAction(
  email: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const rl = limitFixedWindow(
    `forgot-password:${getClientIp({ headers: await headers() })}`,
    FORGOT_PASSWORD_RATE_LIMIT.limit,
    FORGOT_PASSWORD_RATE_LIMIT.windowMs
  );
  if (!rl.ok) return { ok: false, error: 'Too many reset requests. Please try again later.' };

  const validation = forgotPasswordSchema.safeParse({ email });
  if (!validation.success) {
    return { ok: false, error: validation.error.issues.map((i) => i.message).join(', ') };
  }

  try {
    await requestPasswordReset(validation.data.email);
  } catch (error) {
    // Still neutral: an error here must not distinguish existing from missing accounts.
    console.error('[FORGOT PASSWORD]', error);
  }
  return { ok: true };
}

/**
 * Server-action arm for data.auth.acceptInvite. Joins the signed-in user to
 * the invite's org (the invite must be addressed to their email). Returns a
 * result rather than throwing so the reason reaches the user in production.
 */
export async function acceptInviteAction(
  token: string
): Promise<{ ok: true; tenantId: string } | { ok: false; error: string }> {
  const { user } = await requireSession.fromAction();
  const rl = limitFixedWindow(`accept-invite:${user.id}`, 20, 15 * 60_000);
  if (!rl.ok) return { ok: false, error: 'Too many attempts. Please try again later.' };
  if (typeof token !== 'string' || !token) return { ok: false, error: 'No invite provided.' };
  const result = await acceptInviteForUser(token, user);
  return result.ok ? { ok: true, tenantId: result.tenantId } : { ok: false, error: result.reason };
}

/** Server-action arm for data.auth.pendingInvites. Open invites to the caller's email. */
export async function listPendingInvitesAction(): Promise<PendingInvite[]> {
  const { user } = await requireSession.fromAction();
  return listPendingInvitesForUser(user);
}

/** Server-action arm for data.auth.declineInvite. Declines an invite addressed to the caller. */
export async function declineInviteAction(token: string): Promise<void> {
  const { user } = await requireSession.fromAction();
  if (typeof token !== 'string' || !token) return;
  await declineInviteForUser(token, user);
}
