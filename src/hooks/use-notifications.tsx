'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/contexts/auth-context';
import { data } from '@/lib/data-client';
import { commentNotificationPath } from '@/lib/notifications/notification-text';
import type { AppNotification } from '@/types/notifications';

/** How often an open tab checks for new notifications while visible. */
const POLL_MS = 60_000;

/**
 * The signed-in user's notifications, for the avatar menu. Refreshes on mount,
 * when the window regains focus, and once a minute while the tab is visible.
 */
export function useNotifications() {
  const { user, activeTenant, memberships, setActiveTenant } = useAuth();
  const userId = user?.id ?? null;
  const router = useRouter();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const refresh = useCallback(async () => {
    if (!userId) {
      setItems([]);
      setUnreadCount(0);
      return;
    }
    try {
      const page = await data.notifications.list();
      setItems(page.items);
      setUnreadCount(page.unreadCount);
    } catch (err) {
      console.warn('Could not load notifications:', err);
    }
  }, [userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!userId) return;
    const onFocus = () => void refresh();
    window.addEventListener('focus', onFocus);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, POLL_MS);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.clearInterval(timer);
    };
  }, [userId, refresh]);

  const markRead = useCallback((ids: string[]) => {
    const unreadIds = new Set(items.filter((n) => !n.read && ids.includes(n.id)).map((n) => n.id));
    if (unreadIds.size === 0) return;
    setItems((prev) => prev.map((n) => (unreadIds.has(n.id) ? { ...n, read: true } : n)));
    setUnreadCount((c) => Math.max(0, c - unreadIds.size));
    data.notifications.markRead({ ids: [...unreadIds] }).catch((err) => {
      console.warn('Could not mark notification read:', err);
      void refresh();
    });
  }, [items, refresh]);

  const markAllRead = useCallback(() => {
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
    data.notifications.markRead({ all: true }).catch((err) => {
      console.warn('Could not mark notifications read:', err);
      void refresh();
    });
  }, [refresh]);

  /**
   * Opens what a notification points at: the bill's Comments tab, in the org
   * the comment was posted in (switching orgs first if needed, so the thread
   * shown is that org's).
   */
  const openNotification = useCallback((n: AppNotification) => {
    markRead([n.id]);
    if (n.tenantId && n.tenantId !== activeTenant?.tenantId && memberships.some((m) => m.tenantId === n.tenantId)) {
      setActiveTenant(n.tenantId);
    }
    router.push(commentNotificationPath(n.billId));
  }, [markRead, activeTenant?.tenantId, memberships, setActiveTenant, router]);

  return { items, unreadCount, markAllRead, openNotification };
}
