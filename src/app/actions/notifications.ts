'use server';

import { requireSession } from '@/lib/auth/auth-guards';
import { listNotifications, markNotificationsRead } from '@/db/queries/notifications';
import type { MarkNotificationsReadInput, NotificationsPage } from '@/types/notifications';

/** Server-action arm for data.notifications.list. The caller's recent notifications. */
export async function listNotificationsAction(): Promise<NotificationsPage> {
  const { user } = await requireSession.fromAction();
  return listNotifications(user.id);
}

/** Server-action arm for data.notifications.markRead. */
export async function markNotificationsReadAction(input: MarkNotificationsReadInput): Promise<void> {
  const { user } = await requireSession.fromAction();
  return markNotificationsRead(user.id, input);
}
