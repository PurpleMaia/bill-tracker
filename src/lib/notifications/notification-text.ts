// Pure helpers for notification text. No DB access.

/** Longest preview of a comment shown in the menu or an email. */
export const EXCERPT_LENGTH = 140;

/** A one-line preview: whitespace collapsed, cut at a word boundary with an ellipsis. */
export function commentExcerpt(body: string, max = EXCERPT_LENGTH): string {
  const flat = body.replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  // Already on a word boundary: the cut ends a whole word.
  if (flat[max - 1] === ' ') return `${cut.trimEnd()}…`;
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/** "Jane Doe commented on HB 123", with fallbacks for missing names. */
export function commentNotificationTitle(actorName: string | null, billNumber: string | null): string {
  return `${actorName || 'A teammate'} commented on ${billNumber || 'a bill'}`;
}

/**
 * Link that opens the bill's Comments tab on the org board. With the org the
 * comment was posted in, the link switches to that org first (`billOrg`, see
 * UrlBillDetailsDialog), so the thread shown is the one the notification is about.
 */
export function commentNotificationPath(billId: string, tenantId?: string | null): string {
  const org = tenantId ? `&billOrg=${encodeURIComponent(tenantId)}` : '';
  return `/tracker?bill=${encodeURIComponent(billId)}&billTab=comments${org}`;
}

/** Compact relative time for the menu: "just now", "5m", "3h", "2d", then a date. */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const seconds = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'Pacific/Honolulu' });
}
