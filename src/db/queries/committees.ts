import { db } from '@/db/kysely/client';

/** acronym (upper-cased) -> full committee name. */
export type CommitteeNameMap = Record<string, string>;

/**
 * The committees lookup: every committee's acronym mapped to its full name.
 *
 * This is the single source of truth for committee names — the app used to
 * carry a hardcoded copy in src/lib. Keyed by UPPER-CASED acronym so callers
 * (which upper-case referral codes) match regardless of the row's casing.
 * Small, static-per-session data; fetched once and cached client-side.
 */
export async function getCommitteeNames(): Promise<CommitteeNameMap> {
  const rows = await db
    .selectFrom('committees')
    .select(['acronym', 'name'])
    .execute();

  const map: CommitteeNameMap = {};
  for (const row of rows) {
    const key = row.acronym?.trim().toUpperCase();
    if (key) map[key] = row.name;
  }
  return map;
}

/** One entry in the Find Bills committee picker. */
export interface CommitteeOption {
  /** Upper-cased acronym, as stored in bills.current_committee. */
  code: string;
  name: string;
  /** 'House' | 'Senate' when known; joint/unknown committees are null. */
  chamber: string | null;
}

/** Active committees for the search filter, ordered by chamber then name. */
export async function getCommitteeOptions(): Promise<CommitteeOption[]> {
  const rows = await db
    .selectFrom('committees')
    .select(['acronym', 'name', 'chamber'])
    .where('is_active', '=', true)
    .orderBy('chamber')
    .orderBy('name')
    .execute();

  const seen = new Set<string>();
  const options: CommitteeOption[] = [];
  for (const row of rows) {
    const code = row.acronym?.trim().toUpperCase();
    if (!code || seen.has(code)) continue;
    seen.add(code);
    options.push({ code, name: row.name, chamber: row.chamber });
  }
  return options;
}
