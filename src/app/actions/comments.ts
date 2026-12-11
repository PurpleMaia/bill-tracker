'use server';

import { requireMembership, requireSession } from '@/lib/auth/auth-guards';
import { addComment, deleteComment, listComments } from '@/db/queries/bill-comments';
import type { AddCommentInput, BillComment, DeleteCommentParams, ListCommentsParams } from '@/types/comments';

/** Server-action arm for data.comments.list. The org's comments with a tenantId, else the caller's notes. */
export async function listCommentsAction({ billId, tenantId }: ListCommentsParams): Promise<BillComment[]> {
  const { user } = tenantId
    ? await requireMembership.fromAction(tenantId)
    : await requireSession.fromAction();
  return listComments(user.id, billId, tenantId);
}

/** Server-action arm for data.comments.add. Posts in the org with a tenantId, else saves a personal note. */
export async function addCommentAction(input: AddCommentInput): Promise<BillComment> {
  const { user } = input?.tenantId
    ? await requireMembership.fromAction(input.tenantId)
    : await requireSession.fromAction();
  return addComment(user.id, input);
}

/** Server-action arm for data.comments.remove. Authors remove their own; org admins any in their org. */
export async function deleteCommentAction({ commentId, tenantId }: DeleteCommentParams): Promise<void> {
  if (tenantId) {
    const { user, orgRole } = await requireMembership.fromAction(tenantId);
    return deleteComment(user.id, commentId, orgRole === 'admin' ? tenantId : undefined);
  }
  const { user } = await requireSession.fromAction();
  return deleteComment(user.id, commentId);
}
