import { sql } from 'kysely';
import { db } from '@/db/kysely/client';
import { fullNameOrUsername } from '@/lib/auth/profile';
import { isUuid } from '@/lib/bills/search-params';
import { commentExcerpt } from '@/lib/notifications/notification-text';
import type { AppNotification, MarkNotificationsReadInput, NotificationsPage } from '@/types/notifications';

// In-app notifications (the avatar menu). Like every db/queries module these
// functions do no auth: callers pass the session's userId.

const PAGE_SIZE = 20;

export interface CommentEmailRecipient {
  email: string;
  name: string;
}

export interface CommentNotificationFanout {
  /** Recipients who get an email copy (opted in). */
  emailRecipients: CommentEmailRecipient[];
  authorName: string;
  orgName: string;
  billNumber: string | null;
  billTitle: string | null;
}

/**
 * Notifies every OTHER member of the org who tracks the bill that a comment was
 * posted: inserts one in-app notification each and returns who should also get
 * an email. A user_bills row counts when it is scoped to this org, or has a
 * NULL tenant_id (most legacy rows do) and its user is a member of the org.
 */
export async function createCommentNotifications(opts: {
  commentId: string;
  billId: string;
  tenantId: string;
  authorId: string;
}): Promise<CommentNotificationFanout | null> {
  const { commentId, billId, tenantId, authorId } = opts;

  const recipients = await db
    .selectFrom('user_bills as ub')
    .innerJoin('members as m', (join) => join.onRef('m.user_id', '=', 'ub.user_id').on('m.tenant_id', '=', tenantId))
    .innerJoin('user as u', 'u.id', 'ub.user_id')
    .leftJoin('user_preferences as up', 'up.user_id', 'ub.user_id')
    .where('ub.bill_id', '=', billId)
    .where((eb) => eb.or([eb('ub.tenant_id', '=', tenantId), eb('ub.tenant_id', 'is', null)]))
    .where('ub.user_id', '!=', authorId)
    .select(['u.id', 'u.email', 'u.first_name', 'u.last_name', 'u.username', 'up.email_comment_notifications'])
    .distinctOn('u.id')
    .execute();
  if (recipients.length === 0) return null;

  await db
    .insertInto('notifications')
    .values(
      recipients.map((r) => ({
        user_id: r.id,
        type: 'bill_comment',
        tenant_id: tenantId,
        bill_id: billId,
        comment_id: commentId,
        actor_user_id: authorId,
      })),
    )
    .execute();

  const [author, org, bill] = await Promise.all([
    db.selectFrom('user').select(['first_name', 'last_name', 'username']).where('id', '=', authorId).executeTakeFirst(),
    db.selectFrom('tenants').select('name').where('id', '=', tenantId).executeTakeFirst(),
    db.selectFrom('bills').select(['bill_number', 'bill_title']).where('id', '=', billId).executeTakeFirst(),
  ]);

  return {
    // No preferences row means the default, which is on.
    emailRecipients: recipients
      .filter((r) => r.email && r.email_comment_notifications !== false)
      .map((r) => ({
        email: r.email,
        name: fullNameOrUsername({ firstName: r.first_name, lastName: r.last_name, username: r.username }),
      })),
    authorName: author
      ? fullNameOrUsername({ firstName: author.first_name, lastName: author.last_name, username: author.username })
      : 'A teammate',
    orgName: org?.name ?? 'your organization',
    billNumber: bill?.bill_number ?? null,
    billTitle: bill?.bill_title ?? null,
  };
}

/**
 * The user's notifications, unread first (newest first within each group), plus
 * their unread count. Unread lead so none is stranded past the page limit: the
 * menu lists only unread, and reading the top ones brings the next ones in.
 */
export async function listNotifications(userId: string): Promise<NotificationsPage> {
  const [rows, unread] = await Promise.all([
    db
      .selectFrom('notifications as n')
      .innerJoin('bills as b', 'b.id', 'n.bill_id')
      .leftJoin('tenants as t', 't.id', 'n.tenant_id')
      .leftJoin('user as a', 'a.id', 'n.actor_user_id')
      .leftJoin('bill_comments as c', 'c.id', 'n.comment_id')
      .where('n.user_id', '=', userId)
      .select([
        'n.id',
        'n.type',
        'n.bill_id',
        'n.tenant_id',
        'n.created_at',
        'n.read_at',
        'b.bill_number',
        't.name as org_name',
        'a.first_name',
        'a.last_name',
        'a.username',
        'c.body',
      ])
      .orderBy(sql`n.read_at is null`, 'desc')
      .orderBy('n.created_at', 'desc')
      .limit(PAGE_SIZE)
      .execute(),
    db
      .selectFrom('notifications')
      .where('user_id', '=', userId)
      .where('read_at', 'is', null)
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .executeTakeFirst(),
  ]);

  const items: AppNotification[] = rows.map((r) => ({
    id: r.id,
    type: 'bill_comment',
    billId: r.bill_id,
    billNumber: r.bill_number,
    tenantId: r.tenant_id,
    orgName: r.org_name,
    actorName: r.username
      ? fullNameOrUsername({ firstName: r.first_name, lastName: r.last_name, username: r.username })
      : null,
    excerpt: r.body ? commentExcerpt(r.body) : null,
    createdAt: new Date(r.created_at).toISOString(),
    read: r.read_at !== null,
  }));
  return { items, unreadCount: Number(unread?.count ?? 0) };
}

/** Marks the given notifications (or all) read. Only ever touches the user's own rows. */
export async function markNotificationsRead(userId: string, input: MarkNotificationsReadInput): Promise<void> {
  let query = db
    .updateTable('notifications')
    .set({ read_at: new Date() })
    .where('user_id', '=', userId)
    .where('read_at', 'is', null);
  if (!('all' in input && input.all === true)) {
    const ids = Array.isArray((input as { ids?: unknown }).ids)
      ? (input as { ids: unknown[] }).ids.filter((id): id is string => typeof id === 'string' && isUuid(id)).slice(0, 100)
      : [];
    if (ids.length === 0) return;
    query = query.where('id', 'in', ids);
  }
  await query.execute();
}
