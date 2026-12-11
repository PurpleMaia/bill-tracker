import { defineClient } from './define-client';
import { addCommentAction, deleteCommentAction, listCommentsAction } from '@/app/actions/comments';
import type { AddCommentInput, BillComment, BillCommentsPage, DeleteCommentParams, ListCommentsParams } from '@/types/comments';

// ---- fetch arm (hits /api/bills/[id]/comments and /api/comments/[commentId]) ----

async function listCommentsFetch({ billId, tenantId }: ListCommentsParams): Promise<BillCommentsPage> {
  const query = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : '';
  const res = await fetch(`/api/bills/${encodeURIComponent(billId)}/comments${query}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to load comments');
  }
  return res.json();
}

async function addCommentFetch({ billId, body, tenantId }: AddCommentInput): Promise<BillComment> {
  const res = await fetch(`/api/bills/${encodeURIComponent(billId)}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body, tenantId }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to save your comment');
  }
  return res.json();
}

async function deleteCommentFetch({ commentId, tenantId }: DeleteCommentParams): Promise<void> {
  const query = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : '';
  const res = await fetch(`/api/comments/${encodeURIComponent(commentId)}${query}`, { method: 'DELETE' });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to delete the comment');
  }
}

export const commentsClient = defineClient('comments', {
  list: { action: listCommentsAction, fetch: listCommentsFetch },
  add: { action: addCommentAction, fetch: addCommentFetch },
  remove: { action: deleteCommentAction, fetch: deleteCommentFetch },
});
