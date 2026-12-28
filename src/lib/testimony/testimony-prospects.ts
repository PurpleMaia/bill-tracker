import { SCHEDULED_STATUSES } from '@/lib/testimony/testimony-eligibility';
import { testimonyDraftBlockedReason } from '@/lib/testimony/testimony-round';
import { deadlinesForYear } from '@/lib/testimony/session-deadlines';
import type { BillTracker } from '@/types/legislation';
import type { TestimonyProspect } from '@/types/testimony';

/** The bill fields the prospect list reads (a `Bill` fits). */
export interface ProspectBill {
  id: string;
  bill_number: string;
  bill_title?: string | null;
  nickname?: string | null;
  description?: string | null;
  bill_url?: string | null;
  year?: number | null;
  current_bill_status: string;
  committee_assignment?: string | null;
  dead: boolean;
  archived: boolean;
  latest_update: { statustext: string } | null;
  tracked_by?: BillTracker[];
}

/** The testimony fields the prospect list reads (a `TestimonyListItem` fits). */
export interface ProspectTestimony {
  billId: string;
  /** Server-computed: the testimony is for the bill's current hearing round (pre-round rows always are). */
  isCurrentRound: boolean;
  /** Both null for a testimony written before hearing rounds existed (migration 000036). */
  chamber: string | null;
  committee: string | null;
}

/**
 * Bills whose current round the user's testimonies already cover — the
 * coversRound rule: an exact round match covers it; pre-round testimonies
 * (no chamber or committee) cover it only while they are all the bill has,
 * so once a round-tagged testimony exists, later hearings prompt again.
 */
function coveredBillIds(testimonies: readonly ProspectTestimony[]): Set<string> {
  const byBill = new Map<string, ProspectTestimony[]>();
  for (const t of testimonies) {
    const list = byBill.get(t.billId) ?? [];
    list.push(t);
    byBill.set(t.billId, list);
  }
  const covered = new Set<string>();
  for (const [billId, list] of byBill) {
    const tagged = list.filter((t) => t.chamber !== null || t.committee !== null);
    if (tagged.length === 0 ? list.length > 0 : tagged.some((t) => t.isCurrentRound)) covered.add(billId);
  }
  return covered;
}

const SCHEDULED = new Set<string>(SCHEDULED_STATUSES);

/**
 * The "Write testimony" list: bills from the user's board (same list and scope
 * as Contact legislators) the user can draft testimony for — open to the public
 * or not yet (testimonyDraftBlockedReason) — with no testimony of the user's for
 * the bill's current hearing round. Archived, failed and closed
 * bills drop out; duplicates collapse. Keeps the caller's order — the view sorts.
 */
export function buildTestimonyProspects(
  bills: readonly ProspectBill[],
  testimonies: readonly ProspectTestimony[],
  now: Date,
): TestimonyProspect[] {
  const covered = coveredBillIds(testimonies);
  const seen = new Set<string>();
  const prospects: TestimonyProspect[] = [];

  for (const bill of bills) {
    if (seen.has(bill.id) || bill.archived || bill.dead || covered.has(bill.id)) continue;
    seen.add(bill.id);
    const latestStatusText = bill.latest_update?.statustext ?? null;
    const blocked = testimonyDraftBlockedReason({
      dead: bill.dead,
      billStatus: bill.current_bill_status || 'unassigned',
      committeeAssignment: bill.committee_assignment ?? null,
      latestStatusText,
      deadlines: deadlinesForYear(bill.year ?? null),
      year: bill.year ?? null,
      now,
    });
    if (blocked !== null) continue;
    prospects.push({
      billId: bill.id,
      billNumber: bill.bill_number,
      billTitle: bill.bill_title ?? null,
      nickname: bill.nickname ?? null,
      description: bill.description ?? null,
      billUrl: bill.bill_url ?? '',
      year: bill.year ?? null,
      billStatus: bill.current_bill_status,
      committeeAssignment: bill.committee_assignment ?? null,
      latestStatusText,
      scheduled: SCHEDULED.has(bill.current_bill_status),
      trackedBy: bill.tracked_by ?? [],
    });
  }
  return prospects;
}
