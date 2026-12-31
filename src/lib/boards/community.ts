// PURE: what the Community list shows, and in what order.
import { isEnacted } from '@/lib/bills/dead-bill';
import { isPastSessionYear } from '@/lib/bills/session-years';
import { billStagePhrase, scheduledHearing } from '@/lib/bills/bill-status-line';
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

/** Soonest hearing first, then the latest news. */
function soonestFirst(now: Date) {
  const hearing = (bill: BillSearchResult) => {
    const at = scheduledHearing(bill.bill_status, bill.latest_update?.statustext);
    return at && at > now ? at.getTime() : Number.MAX_SAFE_INTEGER;
  };
  return (a: BillSearchResult, b: BillSearchResult) =>
    hearing(a) - hearing(b) || changedAt(b) - changedAt(a) || a.bill_number.localeCompare(b.bill_number);
}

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
  /** Organizations with something on their board, in order. */
  orgs: {
    tenantId: string;
    /** The bills to show from its board when it is listed on its own, as in a search. */
    best: string[];
    /** The bills to show under it on Browse: ones not already higher on the page. */
    bills: string[];
    /** With room to spare, its bills that are higher on the page. */
    above: string[];
  }[];
  /** Organizations with nothing on their board yet. */
  empty: string[];
}

/**
 * Decides the order and which bills to show. Made once when the list arrives, so
 * tracking a bill or following an organization changes its row and moves nothing.
 */
export function planCommunity({ orgs, bills }: Community, now = new Date()): CommunityPlan {
  const soonest = soonestFirst(now);
  const lookup = byId(bills);
  const counts = trackerCounts(orgs);
  const newTo = (list: BillSearchResult[]) => list.filter((b) => !b.is_tracked && isActiveBill(b));
  const top = newTo(bills)
    .filter((b) => (counts.get(b.id) ?? 0) > 1)
    .sort((a, b) => counts.get(b.id)! - counts.get(a.id)! || soonest(a, b))
    .slice(0, PICKS)
    .sort(soonest)
    .map((b) => b.id);
  const listed = orgs
    .filter((o) => o.billCount > 0)
    .map((o) => ({ org: o, fresh: newTo(boardBills(o, lookup)).sort(soonest).map((b) => b.id) }))
    .sort(
      (a, b) =>
        Number(b.org.isFollowing) - Number(a.org.isFollowing) ||
        b.fresh.length - a.fresh.length ||
        a.org.name.localeCompare(b.org.name),
    );
  const shown = new Set(top);
  return {
    top,
    orgs: listed.map(({ org, fresh }) => {
      const picks = fresh.filter((id) => !shown.has(id)).slice(0, PICKS);
      const above = picks.length < PICKS ? fresh.filter((id) => shown.has(id)) : [];
      picks.forEach((id) => shown.add(id));
      return { tenantId: org.tenantId, best: fresh.slice(0, PICKS), bills: picks, above };
    }),
    empty: orgs.filter((o) => o.billCount === 0).map((o) => o.tenantId),
  };
}

/** "SB 2118, HB 1610 and HB 1702 are listed above." */
export function listedAbove(numbers: string[]): string {
  const names = numbers.length > PICKS + 1 ? [...numbers.slice(0, PICKS), `${numbers.length - PICKS} more`] : numbers;
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
  return `${list} ${names.length > 1 ? 'are' : 'is'} listed above.`;
}

/** How far back Following looks for bills an organization added. */
const RECENT_DAYS = 14;

/** What one followed organization added lately. */
export interface OrgNews {
  tenantId: string;
  bills: string[];
  /** The first and last day (YYYY-MM-DD) they were added. */
  from: string;
  to: string;
}

/** The active bills that followed organizations added in the last two weeks, newest first. */
export function recentlyAdded({ orgs, bills }: Community, today: string, now = new Date()): OrgNews[] {
  const lookup = byId(bills);
  const since = new Date(Date.parse(`${today}T00:00:00Z`) - RECENT_DAYS * 86_400_000).toISOString().slice(0, 10);
  return orgs
    .filter((o) => o.isFollowing)
    .flatMap((org) => {
      const added = org.billIds.flatMap((id, i) => {
        const bill = lookup.get(id);
        const day = org.addedOn[i];
        return bill && isActiveBill(bill) && day >= since ? [{ bill, day }] : [];
      });
      if (added.length === 0) return [];
      const days = added.map((a) => a.day).sort();
      return [{
        tenantId: org.tenantId,
        bills: added.map((a) => a.bill).sort(soonestFirst(now)).map((b) => b.id),
        from: days[0],
        to: days[days.length - 1],
      }];
    })
    .sort((a, b) => b.to.localeCompare(a.to));
}

function dayLabel(day: string, options: Intl.DateTimeFormatOptions): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...options, timeZone: 'UTC' });
}

/** When an organization's new bills were added: "Yesterday", "Mon, Feb 8", or "Since Feb 3" over several days. */
export function addedWhen({ from, to }: Pick<OrgNews, 'from' | 'to'>, today: string): string {
  if (from !== to) return `Since ${dayLabel(from, {})}`;
  if (to >= today) return 'Today';
  if (Date.parse(today) - Date.parse(to) === 86_400_000) return 'Yesterday';
  return dayLabel(to, { weekday: 'short' });
}

/** "Last added a bill Jan 22", or null when no date is known. */
export function lastAdded(org: CommunityOrg, today: string): string | null {
  const last = [...org.addedOn].sort().pop();
  if (!last) return null;
  return `Last added a bill ${dayLabel(last, last.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' })}`;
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
