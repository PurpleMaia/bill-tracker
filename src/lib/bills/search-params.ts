/**
 * Pure filter/param logic for the bill search page. No DB access — safe for
 * src/lib per project convention. Shared by the API route, the server action,
 * and the client hook so the three can never disagree about what a filter set
 * means or how a cursor is encoded.
 */

export type DeadFilter = 'all' | 'alive' | 'dead';
export type Chamber = 'house' | 'senate';
/** 'tracked'/'untracked' are user-scoped and only meaningful when logged in. */
export type TrackedFilter = 'all' | 'tracked' | 'untracked';

/** Sessions treated as live. Single source for DEFAULT_FILTERS.years and current_committee. */
export const LIVE_SESSION_YEARS: number[] = [2027];

/** Archived sessions still offered (unticked) in the filter rail and searched by recommendations. */
export const PAST_SESSION_YEARS: number[] = [2026, 2025];

/** What the user picked; 'auto' is resolved to a SortMode by resolveSortMode. */
export const SORT_MODES = ['relevance', 'hearing', 'title'] as const;
export type SortMode = (typeof SORT_MODES)[number];
export type SortChoice = 'auto' | SortMode;

/** A stored or typed sort value, or 'auto' when it isn't one. */
export function parseSortChoice(raw: unknown): SortChoice {
  return SORT_MODES.find((mode) => mode === raw) ?? 'auto';
}

export interface SearchFilters {
  q: string;
  years: number[];
  chambers: Chamber[];
  stages: string[];
  deadFilter: DeadFilter;
  trackedFilter: TrackedFilter;
  /** Legislator ids (uuids) of bill introducers; a bill matches ANY of them. */
  introducerIds: string[];
  /** Committee acronyms (upper-cased) the bill was referred to; a bill
   *  matches ANY of them. */
  committees: string[];
  /** Only bills with a companion (same measure, other chamber) in our records. */
  companionOnly: boolean;
  /** Only fiscal bills: referred to FIN or WAM (see isFiscalBill). */
  fiscalOnly: boolean;
  sort: SortChoice;
}

/**
 * Defaults to the live session(s) rather than every bill, to keep the first
 * screen relevant. 2025 and 2026 are archived (the Legislature no longer serves
 * their pages) and are offered as past sessions in the filter rail. 2027 is the
 * user-testing simulation session until the real 2027 session is scraped (see
 * docs/superpowers/specs/2026-08-26-sim-2027-user-testing-design.md).
 */
export const DEFAULT_FILTERS: SearchFilters = {
  q: '',
  years: [...LIVE_SESSION_YEARS],
  chambers: [],
  stages: [],
  deadFilter: 'all',
  trackedFilter: 'all',
  introducerIds: [],
  committees: [],
  companionOnly: false,
  fiscalOnly: false,
  sort: 'auto',
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Canonical 8-4-4-4-12 hex uuid, any case. */
export function isUuid(s: string): boolean {
  return UUID_RE.test(s);
}

const COMMITTEE_CODE_RE = /^[A-Z0-9]+(-[A-Z0-9]+)*$/;

/** A committee acronym as written in bills.committee_assignment: upper-case alphanumerics,
 *  optionally hyphen-joined (the simulation session's SIM-JHA). */
export function isCommitteeCode(s: string): boolean {
  return COMMITTEE_CODE_RE.test(s);
}

/**
 * Committee acronyms -> upper-cased, deduped list, dropping anything that
 * isn't an acronym. Accepts an array or a comma-separated string.
 */
export function parseCommitteeList(raw: unknown): string[] {
  const parts = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : [];
  return [
    ...new Set(
      parts
        .filter((s): s is string => typeof s === 'string')
        .map((s) => s.trim().toUpperCase())
        .filter(isCommitteeCode),
    ),
  ];
}

/**
 * Comma-separated uuids -> deduped list, dropping anything that isn't one. A
 * lone id (the pre-multi-select URL shape) parses to a one-item list.
 */
export function parseUuidList(raw: string | null): string[] {
  if (!raw) return [];
  return [...new Set(raw.split(',').map((s) => s.trim()).filter(isUuid))];
}

/**
 * Explicit sort wins. 'auto' browses alphabetically when a legislator or
 * committee filter is active and there is no text query (no relevance to rank
 * by); otherwise relevance.
 */
export function resolveSortMode(
  f: Pick<SearchFilters, 'q' | 'introducerIds' | 'committees' | 'sort'>,
): SortMode {
  const picked = parseSortChoice(f.sort);
  if (picked !== 'auto') return picked;
  const hasBrowseFilter = f.introducerIds.length > 0 || f.committees.length > 0;
  return hasBrowseFilter && f.q.trim() === '' ? 'title' : 'relevance';
}

/** Title sort key: lowercased trimmed title, else trimmed bill number, else ''. */
export function titleSortKey(title: string | null, billNumber: string | null): string {
  const t = (title ?? '').trim();
  if (t) return t.toLowerCase();
  return (billNumber ?? '').trim().toLowerCase();
}

export const SEARCH_PAGE_SIZE = 40;

/**
 * True when the query looks like a bill number (HB20, SB 1251, HCR-5).
 * Requires at least one digit, so a bare "sb" stays a word query.
 */
export function isBillNumberQuery(q: string): boolean {
  return /^[hs][bcrm]?[cr]?\s*-?\s*\d+/i.test(q.trim());
}

/**
 * Split a word query into the tokens the substring-fallback branch of
 * searchBills matches individually. The English stemmer is inconsistent across
 * word families ("Environmental" stems to `environment`, but the query word
 * "environment" stems to `environ`), so exact-lexeme FTS silently misses real
 * variants. Each token here is matched with `col ILIKE '%token%'` alongside FTS
 * to catch those variants and partial words.
 *
 * Tokens are lowercased and stripped of the LIKE metacharacters %, _ and \ so a
 * user typing them can't change the substring semantics. (Values are still
 * parameterized at the query, so this is about match meaning, not injection.)
 * Empty tokens are dropped.
 */
export function tokenizeSearchQuery(q: string): string[] {
  return q
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.replace(/[%_\\]/g, ''))
    .filter((t) => t.length > 0);
}

/** House bills start with H, Senate with S — derived, not stored. */
export function chamberPrefixes(chambers: Chamber[]): string[] {
  return chambers.map((c) => (c === 'house' ? 'H' : 'S'));
}

/**
 * Canonical form of a filter set. Sorting arrays and trimming the query is what
 * makes the React Query cache key stable — without it [2025,2026] and
 * [2026,2025] would be cache misses of each other.
 */
export function normalizeFilters(filters: SearchFilters): SearchFilters {
  return {
    q: filters.q.trim().toLowerCase(),
    years: [...filters.years].sort((a, b) => a - b),
    chambers: [...filters.chambers].sort(),
    stages: [...filters.stages].sort(),
    deadFilter: filters.deadFilter,
    trackedFilter: filters.trackedFilter,
    introducerIds: [...filters.introducerIds].sort(),
    committees: [...filters.committees].sort(),
    companionOnly: filters.companionOnly,
    fiscalOnly: filters.fiscalOnly,
    sort: filters.sort,
  };
}

/** Number of filter groups differing from the default — drives the mobile badge. */
export function activeFilterCount(filters: SearchFilters): number {
  let count = 0;
  const years = [...filters.years].sort((a, b) => a - b);
  const defaultYears = [...DEFAULT_FILTERS.years].sort((a, b) => a - b);
  if (JSON.stringify(years) !== JSON.stringify(defaultYears)) count++;
  if (filters.chambers.length > 0) count++;
  if (filters.stages.length > 0) count++;
  if (filters.deadFilter !== DEFAULT_FILTERS.deadFilter) count++;
  if (filters.trackedFilter !== DEFAULT_FILTERS.trackedFilter) count++;
  if (filters.introducerIds.length > 0) count++;
  if (filters.committees.length > 0) count++;
  if (filters.companionOnly) count++;
  if (filters.fiscalOnly) count++;
  return count;
}

export type SearchCursor =
  | { mode: 'relevance'; rank: number; updatedAt: string; id: string }
  | { mode: 'hearing'; key: number; updatedAt: string; id: string }
  | { mode: 'title'; key: string; id: string };

/**
 * Keyset cursor. Base64 keeps it opaque and URL-safe. Relevance keeps the
 * original [rank, updatedAt, id] tuple so old bookmarked cursors still decode;
 * title is ['t', key, id] and hearing is ['h', key, updatedAt, id].
 */
export function encodeCursor(cursor: SearchCursor): string {
  const json =
    cursor.mode === 'title'
      ? JSON.stringify(['t', cursor.key, cursor.id])
      : cursor.mode === 'hearing'
        ? JSON.stringify(['h', cursor.key, cursor.updatedAt, cursor.id])
        : JSON.stringify([cursor.rank, cursor.updatedAt, cursor.id]);
  return Buffer.from(json, 'utf8').toString('base64url');
}

/** Returns null when the cursor is malformed or belongs to another sort mode. */
export function decodeCursor(raw: string, mode: SortMode): SearchCursor | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (!Array.isArray(parsed)) return null;
    if (mode === 'hearing') {
      const [tag, key, updatedAt, id] = parsed;
      if (tag !== 'h' || !Number.isSafeInteger(key)) return null;
      if (typeof updatedAt !== 'string' || Number.isNaN(new Date(updatedAt).getTime())) return null;
      return typeof id === 'string' && isUuid(id) ? { mode, key, updatedAt, id } : null;
    }
    if (parsed.length !== 3) return null;
    const [a, b, id] = parsed;
    if (typeof id !== 'string' || !isUuid(id)) return null;
    if (mode === 'title') {
      if (a !== 't' || typeof b !== 'string') return null;
      return { mode: 'title', key: b, id };
    }
    if (typeof a !== 'number' || typeof b !== 'string') return null;
    if (Number.isNaN(new Date(b).getTime())) return null;
    return { mode: 'relevance', rank: a, updatedAt: b, id };
  } catch {
    return null;
  }
}

/** Serializes filters for the fetch arm's query string. */
export function filtersToQueryString(
  filters: SearchFilters,
  cursor?: string | null,
): string {
  const n = normalizeFilters(filters);
  const qs = new URLSearchParams();
  if (n.q) qs.set('q', n.q);
  if (n.years.length) qs.set('years', n.years.join(','));
  if (n.chambers.length) qs.set('chambers', n.chambers.join(','));
  if (n.stages.length) qs.set('stages', n.stages.join(','));
  if (n.deadFilter !== 'all') qs.set('dead', n.deadFilter);
  if (n.trackedFilter !== 'all') qs.set('tracked', n.trackedFilter);
  if (n.introducerIds.length) qs.set('introducer', n.introducerIds.join(','));
  if (n.committees.length) qs.set('committee', n.committees.join(','));
  if (n.companionOnly) qs.set('companion', '1');
  if (n.fiscalOnly) qs.set('fiscal', '1');
  if (n.sort !== 'auto') qs.set('sort', n.sort);
  if (cursor) qs.set('cursor', cursor);
  return qs.toString();
}

/** Parses a query string back into filters. Unknown values fall back to defaults. */
export function parseSearchParams(params: URLSearchParams): SearchFilters {
  const years = (params.get('years') ?? '')
    .split(',')
    .map((y) => parseInt(y, 10))
    .filter((y) => Number.isFinite(y));
  const chambers = (params.get('chambers') ?? '')
    .split(',')
    .filter((c): c is Chamber => c === 'house' || c === 'senate');
  const stages = (params.get('stages') ?? '').split(',').filter(Boolean);
  const dead = params.get('dead');
  const tracked = params.get('tracked');
  const sort = params.get('sort');

  return {
    q: params.get('q') ?? '',
    years: years.length ? years : [],
    chambers,
    stages,
    deadFilter: dead === 'alive' || dead === 'dead' ? dead : 'all',
    trackedFilter: tracked === 'tracked' || tracked === 'untracked' ? tracked : 'all',
    introducerIds: parseUuidList(params.get('introducer')),
    committees: parseCommitteeList(params.get('committee')),
    companionOnly: params.get('companion') === '1',
    fiscalOnly: params.get('fiscal') === '1',
    sort: parseSortChoice(sort),
  };
}
