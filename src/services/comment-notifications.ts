import { createCommentNotifications } from '@/db/queries/notifications';
import { sendCommentNotificationEmail } from '@/services/email';
import { getAppUrl } from '@/lib/core/app-url';
import { commentExcerpt, commentNotificationPath } from '@/lib/notifications/notification-text';

/**
 * Fan-out after an org comment is posted: an in-app notification for every
 * other member who tracks the bill, plus an email to those who haven't turned
 * comment emails off. Runs after the response (via `after()`) so posting stays
 * fast, and never throws — a failed notification must not fail the comment.
 */
export async function notifyCommentPosted(opts: {
  commentId: string;
  billId: string;
  tenantId: string;
  authorId: string;
  body: string;
}): Promise<void> {
  try {
    const fanout = await createCommentNotifications(opts);
    if (!fanout || fanout.emailRecipients.length === 0) return;
    const appUrl = getAppUrl();
    const url = `${appUrl}${commentNotificationPath(opts.billId, opts.tenantId)}`;
    const settingsUrl = `${appUrl}/tracker`;
    const excerpt = commentExcerpt(opts.body, 500);
    await Promise.allSettled(
      fanout.emailRecipients.map((r) =>
        sendCommentNotificationEmail({
          to: r.email,
          authorName: fanout.authorName,
          orgName: fanout.orgName,
          billNumber: fanout.billNumber,
          billTitle: fanout.billTitle,
          excerpt,
          url,
          settingsUrl,
        }),
      ),
    );
  } catch (error) {
    console.error('Failed to send comment notifications', error);
  }
}
