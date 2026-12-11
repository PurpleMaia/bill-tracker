import { describe, it, expect } from 'vitest';
import {
  MAX_COMMENT_LENGTH,
  canDeleteComment,
  commentRoleLabel,
  normalizeCommentBody,
} from '@/lib/comments/bill-comments';

describe('normalizeCommentBody', () => {
  it('trims surrounding whitespace', () => {
    expect(normalizeCommentBody('  hello \n')).toBe('hello');
  });

  it('keeps inner line breaks and normalizes CRLF', () => {
    expect(normalizeCommentBody('a\r\nb\rc')).toBe('a\nb\nc');
  });

  it('returns null for blank input', () => {
    expect(normalizeCommentBody('   \n\t ')).toBeNull();
    expect(normalizeCommentBody('')).toBeNull();
  });

  it('accepts a body exactly at the limit', () => {
    expect(normalizeCommentBody('x'.repeat(MAX_COMMENT_LENGTH))).toHaveLength(MAX_COMMENT_LENGTH);
  });

  it('rejects a body over the limit', () => {
    expect(() => normalizeCommentBody('x'.repeat(MAX_COMMENT_LENGTH + 1))).toThrow();
  });

  it('measures the limit after trimming', () => {
    expect(normalizeCommentBody(`  ${'x'.repeat(MAX_COMMENT_LENGTH)}  `)).toHaveLength(MAX_COMMENT_LENGTH);
  });

  it('rejects non-string input', () => {
    expect(() => normalizeCommentBody(undefined)).toThrow();
    expect(() => normalizeCommentBody(42)).toThrow();
  });
});

describe('commentRoleLabel', () => {
  it('labels org roles', () => {
    expect(commentRoleLabel('admin')).toBe('Admin');
    expect(commentRoleLabel('worker')).toBe('Worker');
  });

  it('labels an author who left the org', () => {
    expect(commentRoleLabel(null)).toBe('Former member');
  });
});

describe('canDeleteComment', () => {
  it('lets the author delete their own comment or note', () => {
    expect(canDeleteComment({ mine: true, inOrg: true, viewerRole: 'worker' })).toBe(true);
    expect(canDeleteComment({ mine: true, inOrg: false, viewerRole: null })).toBe(true);
  });

  it("lets an org admin delete a teammate's comment", () => {
    expect(canDeleteComment({ mine: false, inOrg: true, viewerRole: 'admin' })).toBe(true);
  });

  it("does not let a worker delete a teammate's comment", () => {
    expect(canDeleteComment({ mine: false, inOrg: true, viewerRole: 'worker' })).toBe(false);
  });

  it('never allows deleting someone else\'s comment outside an org', () => {
    expect(canDeleteComment({ mine: false, inOrg: false, viewerRole: 'admin' })).toBe(false);
  });
});
