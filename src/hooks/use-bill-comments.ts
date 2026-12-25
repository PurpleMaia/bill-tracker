'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/hooks/contexts/auth-context';
import { data } from '@/lib/data-client';
import type { BillComment } from '@/types/comments';

/**
 * A bill's comments (org thread) or personal notes (no org). Owned by the bill
 * dialog rather than the Comments tab: inactive tabs unmount, and the tab pill
 * needs the count before the tab has ever been opened.
 */
export function useBillComments(billId: string | null, refreshKey?: unknown) {
  const { user, activeTenant } = useAuth();
  const tenantId = activeTenant?.tenantId;
  const signedIn = !!user;

  const [comments, setComments] = useState<BillComment[]>([]);
  // Commenting requires tracking the bill; the server decides and enforces it.
  const [canComment, setCanComment] = useState(false);
  // True from the start, so the tab never claims "no comments" before it has looked.
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setComments([]);
    setCanComment(false);
    setError(null);
    if (!signedIn || !billId) return;
    let cancelled = false;
    setLoading(true);
    data.comments
      .list({ billId, tenantId })
      .then((page) => {
        if (cancelled) return;
        setComments(page.comments);
        setCanComment(page.canComment);
      })
      .catch((e: Error) => { if (!cancelled) setError(e.message || 'Failed to load comments'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  // refreshKey: the dialog bumps it when the bill is tracked from inside it, so
  // canComment catches up without reopening the dialog.
  }, [signedIn, billId, tenantId, refreshKey]);

  /** Posts a comment / saves a note. Throws on failure so the caller can keep the draft. */
  const add = useCallback(async (body: string) => {
    if (!billId) return;
    const comment = await data.comments.add({ billId, body, tenantId });
    setComments((prev) => [...prev, comment]);
  }, [billId, tenantId]);

  /** Deletes a comment. Throws on failure. */
  const remove = useCallback(async (commentId: string) => {
    await data.comments.remove({ commentId, tenantId });
    setComments((prev) => prev.filter((c) => c.id !== commentId));
  }, [tenantId]);

  return { comments, canComment, loading, error, add, remove };
}

export type BillCommentsState = ReturnType<typeof useBillComments>;
