import type { Metadata } from 'next';

export const PRODUCT_NAME = 'Hawaiʻi Bill Tracker';

/**
 * Link preview for an org's board page, so a shared link shows the org's name in
 * Slack, email and social posts. The browser tab keeps the product name, as on
 * every page. `org` is null for a private or unknown board, which gets nothing of
 * its own — never leak that a private org exists.
 */
export function boardMetadata(org: { name: string; description: string } | null): Metadata {
  if (!org) return {};
  const title = `${org.name}’s Tracker · ${PRODUCT_NAME}`;
  const description = org.description || `Bills ${org.name} is tracking in the Hawaiʻi legislature.`;
  return { description, openGraph: { title, description } };
}
