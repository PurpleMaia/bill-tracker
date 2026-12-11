import type { OrgRole } from '@/db/types';

// Pure helpers for the bill dialog's Comments tab. No DB access.

/** Matches the CHECK constraint on bill_comments.body. */
export const MAX_COMMENT_LENGTH = 4000;

/**
 * The body to store: trimmed, with Windows line endings normalized. Null when
 * there is nothing to save. Throws on a non-string or an over-long body so a
 * caller can turn it into a 400.
 */
export function normalizeCommentBody(body: unknown): string | null {
  if (typeof body !== 'string') throw new Error('Comment must be text');
  const trimmed = body.replace(/\r\n?/g, '\n').trim();
  if (!trimmed) return null;
  if (trimmed.length > MAX_COMMENT_LENGTH) {
    throw new Error(`Comment must be ${MAX_COMMENT_LENGTH} characters or fewer`);
  }
  return trimmed;
}

/**
 * The tag shown beside an org comment's author. `null` means the author is no
 * longer a member of the org (their comments stay, attributed to them).
 */
export function commentRoleLabel(role: OrgRole | null): string {
  if (role === 'admin') return 'Admin';
  if (role === 'worker') return 'Worker';
  return 'Former member';
}

/**
 * Who may delete a comment: its author always; in an org, an org admin may also
 * remove a teammate's comment (moderation). Personal notes are author-only.
 */
export function canDeleteComment(opts: {
  mine: boolean;
  inOrg: boolean;
  viewerRole: OrgRole | null | undefined;
}): boolean {
  if (opts.mine) return true;
  return opts.inOrg && opts.viewerRole === 'admin';
}
