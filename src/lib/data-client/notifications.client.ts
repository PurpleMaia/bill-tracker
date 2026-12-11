import { defineClient } from './define-client';
import { listNotificationsAction, markNotificationsReadAction } from '@/app/actions/notifications';
import type { MarkNotificationsReadInput, NotificationsPage } from '@/types/notifications';

// ---- fetch arm (hits /api/notifications and /api/notifications/read) ----

async function listNotificationsFetch(): Promise<NotificationsPage> {
  const res = await fetch('/api/notifications');
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to load notifications');
  }
  return res.json();
}

async function markNotificationsReadFetch(input: MarkNotificationsReadInput): Promise<void> {
  const res = await fetch('/api/notifications/read', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to update notifications');
  }
}

export const notificationsClient = defineClient('notifications', {
  list: { action: listNotificationsAction, fetch: listNotificationsFetch },
  markRead: { action: markNotificationsReadAction, fetch: markNotificationsReadFetch },
});
