import { sql } from 'kysely';
import { db } from '@/db/kysely/client';
import { getUserPreferences } from '@/db/queries/user-preferences';
import { getLatestStatusUpdates } from '@/db/queries/bills-read';
import { toBillSearchResult } from '@/db/queries/bill-mappers';
import { getCompanions } from '@/db/queries/companions';
import {
  buildInterestTerms,
  anyWordMatchPattern,
  groupTermsByLabel,
} from '@/lib/bills/recommendation-topics';
import { RECOMMENDATION_YEARS } from '@/lib/bills/session-years';
import { rankRecommendations } from '@/lib/bills/recommendation-ranking';
import type { RecommendedBill } from '@/types/legislation';

export interface RecommendationsResponse {
  hasInterests: boolean;
  items: RecommendedBill[];
}

/** Safety cap on candidates pulled before ranking. */
const CANDIDATE_CAP = 500;

/**
 * SQL prefilter for status updates that carry a hearing date/time, mirroring
 * HEARING_DATETIME_PATTERN in lib/testimony/hearing-schedule.ts (e.g. "... on
 * Friday, 01-31-25 9:15AM ..."). The ranking parses the text itself.
 */
// Also matches deletion/cancellation notices, which repeat the time they
// cancel; nextHearing() uses them to drop that time.
const HEARING_NOTICE_PATTERN =
  '[0-9]{1,2}-[0-9]{1,2}-[0-9]{2,4}[,[:space:]]+(at[[:space:]]+)?[0-9]{1,2}:[0-9]{2}[[:space:]]*[AP]';

/**
 * Every hearing notice (scheduled, deleted or canceled) for each bill. The
 * ranking works out the next live hearing from all of them, rather than trusting
 * one "latest" row: a newer non-hearing update would hide a hearing, and
 * same-day notices have no reliable order.
 */
async function getHearingNotices(billIds: string[]): Promise<Map<string, string[]>> {
  const byBill = new Map<string, string[]>();
  if (billIds.length === 0) return byBill;
  const rows = await db
    .selectFrom('status_updates')
    .select(['bill_id', 'statustext'])
    .where('bill_id', 'in', billIds)
    .where(sql<boolean>`statustext ~* ${HEARING_NOTICE_PATTERN}`)
    .execute();
  for (const r of rows) {
    const list = byBill.get(r.bill_id);
    if (list) list.push(r.statustext);
    else byBill.set(r.bill_id, [r.statustext]);
  }
  return byBill;
}

/**
 * Bills in the current session matching the user's interests. Excludes bills the
 * user already tracks: with an active org (`tenantId`), any bill they or a
 * teammate tracks there; with none, any bill of their own. A term matches by phrase FTS or as a word-anchored regex on
 * title/description (never per-token).
 */
export async function getRecommendedBills(
  userId: string,
  { tenantId = null, now = new Date() }: { tenantId?: string | null; now?: Date } = {},
): Promise<RecommendationsResponse> {
  const prefs = await getUserPreferences(userId);
  const groups = groupTermsByLabel(buildInterestTerms(prefs.interest_topics, prefs.interest_keywords));
  if (groups.length === 0) return { hasInterests: false, items: [] };

  const trackedExpr = tenantId
    ? sql<boolean>`exists (select 1 from user_bills ub where ub.bill_id = bills.id and ub.tenant_id = ${tenantId} and (
        ub.user_id = ${userId}
        or (
          exists (select 1 from members m where m.tenant_id = ub.tenant_id and m.user_id = ${userId})
          and exists (select 1 from members m where m.tenant_id = ub.tenant_id and m.user_id = ub.user_id)
        )))`
    : sql<boolean>`exists (select 1 from user_bills ub where ub.bill_id = bills.id and ub.user_id = ${userId})`;

  // One match flag per topic or keyword, computed once in the inner query. OFFSET 0
  // keeps Postgres from inlining it, which would re-evaluate every expression in
  // the outer WHERE.
  let inner = db
    .selectFrom('bills')
    .select([
      'id',
      'bill_number',
      'bill_title',
      'description',
      'year',
      'bill_status',
      'dead',
      'bill_url',
      'updated_at',
      'nickname',
      'committee_assignment',
    ])
    // Includes archived past sessions; newer years are ordered (and ranked) first.
    .where('year', 'in', RECOMMENDATION_YEARS)
    .where(sql<boolean>`not ${trackedExpr}`);
  groups.forEach(({ terms }, i) => {
    const phrases = sql.join(terms.map((term) => sql`phraseto_tsquery('english', ${term})`), sql` || `);
    inner = inner.select(
      sql<boolean>`(search_vector @@ (${phrases}) OR concat_ws(E'\\n', bill_title, description) ~* ${anyWordMatchPattern(terms)})`.as(`m${i}`),
    ) as typeof inner;
  });

  const anyMatch = sql.join(
    groups.map((_, i) => sql.ref(`c.m${i}`)),
    sql` OR `,
  );
  const rows: any[] = await db
    .selectFrom(inner.offset(0).as('c'))
    .selectAll()
    .where(sql<boolean>`(${anyMatch})`)
    // Newest session first, so the candidate cap keeps newer bills over archived ones.
    .orderBy(sql`c.year desc nulls last, c.dead asc, c.updated_at desc nulls last`)
    .limit(CANDIDATE_CAP)
    .execute();

  const ids = rows.map((r) => r.id);
  const [updates, notices, companions] = await Promise.all([
    getLatestStatusUpdates(ids),
    getHearingNotices(ids),
    getCompanions(ids),
  ]);

  const candidates = rows.map((r) => {
    const matched: string[] = [];
    groups.forEach(({ label }, i) => {
      if (r[`m${i}`]) matched.push(label);
    });
    return {
      ...toBillSearchResult(r, updates.get(r.id), false),
      companion: companions[r.id] ?? null,
      matched,
      hearing_notices: notices.get(r.id) ?? [],
    };
  });

  return { hasInterests: true, items: rankRecommendations(candidates, now) };
}
