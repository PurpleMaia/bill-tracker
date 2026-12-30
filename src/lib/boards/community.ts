// PURE: what the Community list shows, and in what order.
import { isEnacted } from '@/lib/bills/dead-bill';
import { isPastSessionYear } from '@/lib/bills/session-years';
import { billStagePhrase } from '@/lib/bills/bill-status-line';
import { isBillNumberQuery, tokenizeSearchQuery } from '@/lib/bills/search-params';
import type { BillSearchResult } from '@/types/legislation';
import type { Community, CommunityOrg } from '@/types/tenant';

/** Bills shown under each organization, and in the row of bills most of them track. */
const PICKS = 3;

/** First letter or digit of the first two words ("Food+ Policy" is FP). */
export function initials(name: string): string {
  const firsts = name
    .split(/\s+/)
    // Array.from splits by code point, so an emoji isn't cut in half.
    .map((w) => Array.from(w).find((ch) => /[\p{L}\p{N}]/u.test(ch)))
    .filter((ch): ch is string => !!ch);
  return firsts.slice(0, 2).join('').toUpperCase() || '?';
}

/** Still worth tracking: not failed, vetoed, a law already, or from a past session. */
export function isActiveBill(bill: Pick<BillSearchResult, 'dead' | 'bill_status' | 'bill_number' | 'year' | 'latest_update'>): boolean {
  if (bill.dead || isEnacted(bill.bill_status) || isPastSessionYear(bill.year)) return false;
  const phrase = billStagePhrase({ bill_number: bill.bill_number, status: bill.bill_status, dead: false }, bill.latest_update?.statustext);
  return phrase !== 'Vetoed';
}

const changedAt = (bill: BillSearchResult) => new Date(bill.latest_update?.date ?? bill.updated_at ?? 0).getTime() || 0;

function byId(bills: BillSearchResult[]): Map<string, BillSearchResult> {
  return new Map(bills.map((b) => [b.id, b]));
}

function boardBills(org: CommunityOrg, bills: Map<string, BillSearchResult>): BillSearchResult[] {
  return org.billIds.flatMap((id) => bills.get(id) ?? []);
}

/** How many organizations track each bill. */
export function trackerCounts(orgs: CommunityOrg[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const org of orgs) for (const id of org.billIds) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}

export interface CommunityPlan {
  /** Bills the viewer doesn't have that most organizations do. */
  top: string[];
  /** Organizations with something on their board, in order, and the bills shown for each. */
  orgs: { tenantId: string; bills: string[] }[];
  /** Organizations with nothing on their board yet. */
  empty: string[];
}

/**
 * Decides the order and which bills to show. Made once when the list arrives, so
 * tracking a bill or following an organization changes its row and moves nothing.
 */
export function planCommunity({ orgs, bills }: Community): CommunityPlan {
  const lookup = byId(bills);
  const counts = trackerCounts(orgs);
  const newTo = (list: BillSearchResult[]) => list.filter((b) => !b.is_tracked && isActiveBill(b));
  const top = newTo(bills)
    .filter((b) => (counts.get(b.id) ?? 0) > 1)
    .sort((a, b) => counts.get(b.id)! - counts.get(a.id)! || changedAt(b) - changedAt(a) || a.bill_number.localeCompare(b.bill_number))
    .slice(0, PICKS)
    .map((b) => b.id);
  const listed = orgs
    .filter((o) => o.billCount > 0)
    .map((o) => ({ org: o, fresh: newTo(boardBills(o, lookup)) }))
    .sort(
      (a, b) =>
        Number(b.org.isFollowing) - Number(a.org.isFollowing) ||
        b.fresh.length - a.fresh.length ||
        a.org.name.localeCompare(b.org.name),
    );
  return {
    top,
    orgs: listed.map(({ org, fresh }) => ({
      tenantId: org.tenantId,
      // The bills already in the top row come last: each one here adds something.
      bills: fresh
        .sort(
          (a, b) =>
            Number(top.includes(a.id)) - Number(top.includes(b.id)) ||
            changedAt(b) - changedAt(a) ||
            a.bill_number.localeCompare(b.bill_number),
        )
        .slice(0, PICKS)
        .map((b) => b.id),
    })),
    empty: orgs.filter((o) => o.billCount === 0).map((o) => o.tenantId),
  };
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** What an organization's board has for the viewer: the words above its bills. */
export function boardSummary(org: CommunityOrg, bills: BillSearchResult[], compares: boolean): { lead: string; shared: string | null } {
  const total = plural(org.billCount, 'bill');
  const active = boardBills(org, byId(bills)).filter(isActiveBill);
  if (active.length === 0) return { lead: org.billCount ? 'No active bills right now' : 'Nothing on their board yet', shared: null };
  if (!compares) return { lead: total, shared: null };
  const fresh = active.filter((b) => !b.is_tracked).length;
  if (fresh === 0) {
    return {
      lead: active.length === org.billCount
        ? org.billCount === 1 ? 'You track their one bill' : `You track all ${org.billCount} of their bills`
        : 'You track all of their active bills',
      shared: null,
    };
  }
  const both = active.length - fresh;
  return { lead: `${plural(fresh, 'active bill')} you don’t track yet`, shared: both ? `${both} you both track` : null };
}

/** Bills and organizations matching what was typed; null when nothing was. */
export function searchCommunity(
  { orgs, bills }: Community,
  query: string,
): { bills: { bill: BillSearchResult; orgs: CommunityOrg[] }[]; orgs: CommunityOrg[] } | null {
  const q = query.trim();
  if (!q) return null;
  const number = isBillNumberQuery(q) ? q.replace(/[\s-]/g, '').toUpperCase() : null;
  const plain = (b: BillSearchResult) => b.bill_number.replace(/[\s-]/g, '').toUpperCase();
  const words = tokenizeSearchQuery(q);
  const hasAll = (...parts: (string | null)[]) => {
    const text = parts.join(' ').toLowerCase();
    return words.length > 0 && words.every((w) => text.includes(w));
  };
  const counts = trackerCounts(orgs);
  return {
    bills: bills
      .filter((b) =>
        number
          ? plain(b).startsWith(number)
          : hasAll(b.nickname, b.bill_title, b.description),
      )
      .sort(
        (a, b) =>
          Number(plain(b) === number) - Number(plain(a) === number) ||
          Number(isActiveBill(b)) - Number(isActiveBill(a)) ||
          (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) ||
          a.bill_number.localeCompare(b.bill_number, undefined, { numeric: true }),
      )
      .map((bill) => ({ bill, orgs: orgs.filter((o) => o.billIds.includes(bill.id)) })),
    orgs: number ? [] : orgs.filter((o) => hasAll(o.name, o.description)),
  };
}
