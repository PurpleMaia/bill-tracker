import type { OrgRole } from '@/db/types';

/** One comment on a bill — an org comment, or a personal note when not in an org. */
export interface BillComment {
  id: string;
  billId: string;
  body: string;
  /** ISO timestamp. */
  createdAt: string;
  /** Display name of the author. */
  author: string;
  /**
   * The author's current role in the org the comment belongs to; null for a
   * personal note, or for an author who has since left the org.
   */
  authorRole: OrgRole | null;
  /** Written by the current user. */
  mine: boolean;
}

/** A bill's comments plus whether the caller may add one. */
export interface BillCommentsPage {
  comments: BillComment[];
  /** Only users who track the bill may comment (or keep notes) on it. */
  canComment: boolean;
}

export interface ListCommentsParams {
  billId: string;
  /** With a tenantId: that org's comments. Without: the caller's personal notes. */
  tenantId?: string;
}

export interface AddCommentInput {
  billId: string;
  body: string;
  /** The org to post in; omitted for a personal note. */
  tenantId?: string;
}

export interface DeleteCommentParams {
  commentId: string;
  /** The org the comment belongs to — lets an org admin remove a teammate's comment. */
  tenantId?: string;
}
