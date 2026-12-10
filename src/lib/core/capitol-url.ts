/**
 * The scraper stores Legislature URLs (bill pages, version and committee-report
 * documents) on the `data.capitol.hawaii.gov` host. That host is for machine
 * access; links shown to people should open the public `www.` site instead.
 *
 * Apply this only where a URL becomes a link a person opens (an href, an
 * export cell). Leave stored values and server-side fetches untouched: the
 * stored `bill_url` is also used to identify a bill when tracking it.
 */
const DATA_HOST = /^(https?:)?\/\/data\.capitol\.hawaii\.gov(?=[/?#:]|$)/i;

export function toPublicCapitolUrl(url: string): string;
export function toPublicCapitolUrl(url: string | null | undefined): string | null | undefined;
export function toPublicCapitolUrl(url: string | null | undefined): string | null | undefined {
  if (!url) return url;
  return url.replace(DATA_HOST, (_, protocol: string | undefined) => `${protocol ?? 'https:'}//www.capitol.hawaii.gov`);
}
