import { sql } from 'kysely';
import { db } from '@/db/kysely/client';
import type { Json } from '@/db/types';
import type { BillCompanion } from '@/types/legislation';
import {
  ENACTED_STATUSES,
  normalizeCompanionNumber,
  parseCompanionRefs,
  pickCompanion,
  reverseLookupProbe,
  suffixedNumberPattern,
  type CompanionCandidate,
} from '@/lib/bills/companions';

/**
 * For the dead bills among `billIds`, the companion each one has, keyed by the dead
 * bill's id. A live companion is preferred; a dead one is returned when both twins
 * failed, so the card can still name it. Pairing is symmetric — either bill's `companions` may list the
 * other — because a stalled bill may never be re-scraped, while its live twin is.
 *
 * Always a fixed number of queries (dead rows, candidates, org statuses), however
 * many bills a board holds. With `tenantId`, a companion the org tracks reports the
 * org's own status; otherwise its public `bill_status`.
 */
export async function getCompanions(
  billIds: string[],
  tenantId?: string,
): Promise<Record<string, BillCompanion>> {
  if (billIds.length === 0) return {};

  const deadRows: CompanionCandidate[] = await db
    .selectFrom('bills')
    .select(['id', 'bill_number', 'year', 'dead', 'archived', 'bill_status', 'companions'])
    .where('id', 'in', billIds)
    .where('dead', '=', true)
    .execute();
  if (deadRows.length === 0) return {};

  // Forward: numbers the dead bills list. Reverse: live bills that list a dead bill.
  const forwardNumbers = [
    ...new Set(deadRows.flatMap((r) => parseCompanionRefs(r.companions).map((c) => normalizeCompanionNumber(c.bill_number)))),
  ].filter(Boolean);
  const reverseRefs = [
    ...new Set(deadRows.map((r) => reverseLookupProbe(r.bill_number)).filter((p): p is string => !!p)),
  ];

  const candidates: CompanionCandidate[] = await db
    .selectFrom('bills')
    .select(['id', 'bill_number', 'year', 'dead', 'archived', 'bill_status', 'companions'])
    .where((eb) => {
      const ors = [];
      if (forwardNumbers.length > 0) ors.push(eb('bill_number', 'in', forwardNumbers));
      // Rows still stored with draft suffixes ("SB1432 SD2"); isPair normalizes them.
      for (const n of forwardNumbers) ors.push(eb('bill_number', 'like', suffixedNumberPattern(n)));
      for (const ref of reverseRefs) ors.push(eb('companions', '@>', sql<Json>`${ref}::jsonb`));
      return ors.length > 0 ? eb.or(ors) : eb.val(false);
    })
    .execute();
  if (candidates.length === 0) return {};

  const picked = new Map<string, CompanionCandidate>();
  for (const dead of deadRows) {
    const companion = pickCompanion(dead, candidates);
    if (companion) picked.set(dead.id, companion);
  }
  if (picked.size === 0) return {};

  const orgStatuses: Record<string, string> = {};
  if (tenantId) {
    const rows = await db
      .selectFrom('org_bills')
      .select(['bill_id', 'bill_status'])
      .where('tenant_id', '=', tenantId)
      .where('bill_id', 'in', [...new Set([...picked.values()].map((c) => c.id))])
      .execute();
    for (const row of rows) orgStatuses[row.bill_id] = row.bill_status;
  }

  const out: Record<string, BillCompanion> = {};
  for (const [deadId, c] of picked) {
    out[deadId] = {
      id: c.id,
      bill_number: c.bill_number ?? '',
      year: c.year,
      status: orgStatuses[c.id] ?? c.bill_status ?? '',
      enacted: ENACTED_STATUSES.includes(c.bill_status ?? ''),
      dead: c.dead,
    };
  }
  return out;
}
