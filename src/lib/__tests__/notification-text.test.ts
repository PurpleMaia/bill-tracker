import { describe, it, expect } from 'vitest';
import {
  commentExcerpt,
  commentNotificationPath,
  commentNotificationTitle,
  timeAgo,
} from '@/lib/notifications/notification-text';

describe('commentExcerpt', () => {
  it('collapses whitespace and line breaks', () => {
    expect(commentExcerpt('  hi\n\nthere   team ')).toBe('hi there team');
  });

  it('leaves short text alone', () => {
    expect(commentExcerpt('short', 10)).toBe('short');
  });

  it('cuts long text at a word boundary with an ellipsis', () => {
    const out = commentExcerpt('the quick brown fox jumps over the lazy dog', 20);
    expect(out).toBe('the quick brown fox…');
    expect(out.length).toBeLessThanOrEqual(20);
  });

  it('hard-cuts a single long word', () => {
    const out = commentExcerpt('x'.repeat(50), 10);
    expect(out).toBe(`${'x'.repeat(9)}…`);
  });
});

describe('commentNotificationTitle', () => {
  it('names the actor and bill', () => {
    expect(commentNotificationTitle('Jane Doe', 'HB 123')).toBe('Jane Doe commented on HB 123');
  });

  it('falls back when either is missing', () => {
    expect(commentNotificationTitle(null, null)).toBe('A teammate commented on a bill');
  });
});

describe('commentNotificationPath', () => {
  it('opens the comments tab on the tracker', () => {
    expect(commentNotificationPath('abc')).toBe('/tracker?bill=abc&billTab=comments');
  });

  it('carries the org the comment was posted in', () => {
    expect(commentNotificationPath('abc', 't1')).toBe('/tracker?bill=abc&billTab=comments&billOrg=t1');
  });
});

describe('timeAgo', () => {
  const now = new Date('2026-12-10T12:00:00Z');
  it('formats recent times compactly', () => {
    expect(timeAgo('2026-12-10T11:59:30Z', now)).toBe('just now');
    expect(timeAgo('2026-12-10T11:55:00Z', now)).toBe('5m');
    expect(timeAgo('2026-12-10T09:00:00Z', now)).toBe('3h');
    expect(timeAgo('2026-12-08T12:00:00Z', now)).toBe('2d');
  });

  it('falls back to a date after a week', () => {
    expect(timeAgo('2026-11-20T22:00:00Z', now)).toBe('Nov 20');
  });

  it('treats a future time as just now', () => {
    expect(timeAgo('2026-12-10T12:05:00Z', now)).toBe('just now');
  });
});
