/**
 * URL helpers for the bill details dialog. The open bill lives in the host
 * page's query string (`?bill=<id>`) so browser back — and the Contact /
 * Testimony pages' Back button via `returnTo` — can land on it again.
 */

export const BILL_PARAM = 'bill';
export const RETURN_TO_PARAM = 'returnTo';
/** Optional tab to open the dialog on (e.g. `comments` from a notification link). */
export const BILL_TAB_PARAM = 'billTab';

/**
 * Optional org (tenant id) the linked bill should be shown in, e.g. the org a
 * comment notification came from. Honored only for an org the user belongs to.
 */
export const BILL_ORG_PARAM = 'billOrg';

/** Tabs a link may open the dialog on. */
export const LINKABLE_BILL_TABS = ['overview', 'versions', 'comments'] as const;
export type LinkableBillTab = (typeof LINKABLE_BILL_TABS)[number];

/** The `billTab` value if it names a linkable tab, else null. */
export function parseBillTab(value: string | null | undefined): LinkableBillTab | null {
  return (LINKABLE_BILL_TABS as readonly string[]).includes(value ?? '') ? (value as LinkableBillTab) : null;
}

/**
 * Set (or, with `billId` null, remove) the `bill` param on a query string,
 * keeping every other param. Returns `?…`, or `''` when nothing remains.
 * Removing the bill also drops `billTab`, which only means something while a
 * dialog is open — left behind, it would open the next bill on that tab.
 */
export function withBillParam(search: string, billId: string | null): string {
  const params = new URLSearchParams(search);
  if (billId === null) {
    params.delete(BILL_PARAM);
    params.delete(BILL_TAB_PARAM);
    params.delete(BILL_ORG_PARAM);
  } else params.set(BILL_PARAM, billId);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

/** Link from the dialog to a bill's testimony/contact page that remembers where to come back to. */
export function billActionHref(billId: string, action: 'testimony' | 'contact', returnTo?: string): string {
  const base = `/bills/${billId}/${action}`;
  return returnTo ? `${base}?${RETURN_TO_PARAM}=${encodeURIComponent(returnTo)}` : base;
}

/** A path (`/x?a=1&bill=2#h`) with the open-bill param removed, e.g. to return somewhere without reopening a dialog. */
export function stripBillParam(path: string): string {
  const hashAt = path.indexOf('#');
  const hash = hashAt === -1 ? '' : path.slice(hashAt);
  const beforeHash = hashAt === -1 ? path : path.slice(0, hashAt);
  const queryAt = beforeHash.indexOf('?');
  if (queryAt === -1) return path;
  return beforeHash.slice(0, queryAt) + withBillParam(beforeHash.slice(queryAt), null) + hash;
}

/** Whether the query string carries anything besides the open-bill param. */
export function hasNonBillParams(search: string): boolean {
  return Array.from(new URLSearchParams(search).keys()).some((key) => key !== BILL_PARAM);
}
