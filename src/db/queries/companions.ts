import { sql, type RawBuilder } from 'kysely';
import { db } from '@/db/kysely/client';
import type { BillCompanion } from '@/types/legislation';
import {
  ENACTED_STATUSES,
  normalizeCompanionNumber,
  parseCompanionRefs,
  pickCompanion,
  type CompanionCandidate,
} from '@/lib/bills/companions';

/** SQL twin of normalizeCompanionNumber() in lib/bills/companions.ts; keep the two in step. */
const normalizedNumber = (value: RawBuilder<unknown>) =>
  sql<string>`regexp_replace(upper(${value}), '\\y[HSC]D\\d+\\y|\\s+', '', 'g')`;

/** One row per entry of a `companions` column; none when it is NULL or not an array. */
const companionEntries = (column: RawBuilder<unknown>) =>
  sql`jsonb_array_elements(case when jsonb_typeof(${column}) = 'array' then ${column} else '[]'::jsonb end)`;

/**
 * True for a `bills` row whose companion is in the table, for the Find Bills filter.
 * Same rule as isPair() (either bill lists the other, link year matching when given),
 * so the filter returns exactly the bills whose cards name a companion. Uncorrelated:
 * the pairs are worked out once per query, not once per bill.
 */
export const hasCompanionExpr = sql<boolean>`bills.id in (
  select unnest(array[a.id, b.id])
  from bills a
  cross join lateral ${companionEntries(sql`a.companions`)} as ref
  join bills b on ${normalizedNumber(sql`b.bill_number`)} = ${normalizedNumber(sql`ref ->> 'bill_number'`)}
  where a.id <> b.id
    and ${normalizedNumber(sql`b.bill_number`)} <> ''
    and (jsonb_typeof(ref -> 'year') is distinct from 'number' or ref -> 'year' = to_jsonb(b.year))
    and not (
      ${normalizedNumber(sql`a.bill_number`)} is not distinct from ${normalizedNumber(sql`b.bill_number`)}
      and a.year is not distinct from b.year
    )
)`;

/**
 * The companion of each bill in `billIds` that has one, keyed by bill id, whether the
 * bill is alive or dead. A live companion is preferred; a dead one is returned when
 * there is no live one, so the card can still name it. Pairing is symmetric — either
 * bill's `companions` may list the other — because a stalled bill may never be
 * re-scraped, while its live twin is.
 *
 * Always a fixed number of queries (bill rows, candidates, org statuses), however
 * many bills a board holds. With `tenantId`, a companion the org tracks reports the
 * org's own status; otherwise its public `bill_status`.
 */
export async function getCompanions(
  billIds: string[],
  tenantId?: string,
): Promise<Record<string, BillCompanion>> {
  if (billIds.length === 0) return {};

  const billRows: CompanionCandidate[] = await db
    .selectFrom('bills')
    .select(['id', 'bill_number', 'year', 'dead', 'archived', 'bill_status', 'companions'])
    .where('id', 'in', billIds)
    .execute();
  if (billRows.length === 0) return {};

  // Forward: numbers these bills list. Reverse: bills that list one of these.
  // Numbers only; the year check is left to isPair.
  const listedNumbers = [
    ...new Set(billRows.flatMap((r) => parseCompanionRefs(r.companions).map((c) => normalizeCompanionNumber(c.bill_number)))),
  ].filter(Boolean);
  const ownNumbers = [...new Set(billRows.map((r) => normalizeCompanionNumber(r.bill_number)))].filter(Boolean);

  const candidates: CompanionCandidate[] = await db
    .selectFrom('bills')
    .select(['id', 'bill_number', 'year', 'dead', 'archived', 'bill_status', 'companions'])
    .where(
      sql<boolean>`(
        ${normalizedNumber(sql`bill_number`)} = any(${listedNumbers}::text[])
        or exists (
          select 1 from ${companionEntries(sql`companions`)} as ref
          where ${normalizedNumber(sql`ref ->> 'bill_number'`)} = any(${ownNumbers}::text[])
        )
      )`,
    )
    .execute();
  if (candidates.length === 0) return {};

  // Index candidates by their own number and by each number they list, so a board's
  // bills aren't each compared with every candidate. isPair still has the final say.
  const byNumber = new Map<string, Set<CompanionCandidate>>();
  for (const c of candidates) {
    const numbers = [c.bill_number, ...parseCompanionRefs(c.companions).map((ref) => ref.bill_number)];
    for (const n of numbers.map(normalizeCompanionNumber)) {
      if (!byNumber.has(n)) byNumber.set(n, new Set());
      byNumber.get(n)!.add(c);
    }
  }

  const picked = new Map<string, CompanionCandidate>();
  for (const bill of billRows) {
    const numbers = [bill.bill_number, ...parseCompanionRefs(bill.companions).map((ref) => ref.bill_number)];
    const nearby = new Set(numbers.flatMap((n) => [...(byNumber.get(normalizeCompanionNumber(n)) ?? [])]));
    const companion = pickCompanion(bill, [...nearby]);
    if (companion) picked.set(bill.id, companion);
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
  for (const [billId, c] of picked) {
    out[billId] = {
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
