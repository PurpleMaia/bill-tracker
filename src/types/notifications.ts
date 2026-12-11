/** One in-app notification, as shown in the avatar menu. */
export interface AppNotification {
  id: string;
  type: 'bill_comment';
  billId: string;
  /** e.g. "HB 123"; null when the scraper has no number for the bill. */
  billNumber: string | null;
  /** The org the comment was posted in. */
  tenantId: string | null;
  orgName: string | null;
  /** Display name of whoever triggered it; null if their account is gone. */
  actorName: string | null;
  /** The start of the comment, for a preview line. Null if it was deleted. */
  excerpt: string | null;
  /** ISO timestamp. */
  createdAt: string;
  read: boolean;
}

export interface NotificationsPage {
  items: AppNotification[];
  unreadCount: number;
}

/** Mark specific notifications read, or all of them. */
export type MarkNotificationsReadInput = { ids: string[] } | { all: true };
