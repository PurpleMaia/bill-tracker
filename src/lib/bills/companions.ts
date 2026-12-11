// PURE companion-bill pairing (no DB). A Hawaiʻi measure is often introduced as a
// companion pair (HB123 / SB456); usually only one advances and the other dies on a
// deadline. These helpers find a dead bill's live companion so the board can say
// "Moving as SB 456" instead of "Failed". `bills.dead` itself is never changed.
import type { BillCompanion } from '@/types/legislation';
import { statusRank } from '@/lib/bills/derived-status';

export interface CompanionRef {
  bill_number: string;
  year: number | null;
}

export interface CompanionCandidate {
  id: string;
  bill_number: string | null;
  year: number | null;
  dead: boolean;
  archived: boolean;
  bill_status: string | null;
  /** Raw `bills.companions` jsonb; parsed tolerantly. */
  companions: unknown;
}

export const ENACTED_STATUSES: readonly string[] = ['governorSigns', 'lawWithoutSignature'];

/** "sb 456 SD1" → "SB456": uppercase, no spaces, no HD/SD/CD draft suffixes. */
export function normalizeCompanionNumber(n: string | null | undefined): string {
  if (!n) return '';
  return n
    .toUpperCase()
    .replace(/\b[HSC]D\d+\b/g, '')
    .replace(/\s+/g, '');
}

/** Tolerant parse of `bills.companions`: anything malformed is dropped. */
export function parseCompanionRefs(raw: unknown): CompanionRef[] {
  if (!Array.isArray(raw)) return [];
  const out: CompanionRef[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const { bill_number, year } = entry as Record<string, unknown>;
    if (typeof bill_number !== 'string' || !bill_number.trim()) continue;
    out.push({ bill_number, year: typeof year === 'number' ? year : null });
  }
  return out;
}

function lists(from: CompanionCandidate, to: CompanionCandidate): boolean {
  const target = normalizeCompanionNumber(to.bill_number);
  if (!target) return false;
  return parseCompanionRefs(from.companions).some(
    (ref) => normalizeCompanionNumber(ref.bill_number) === target && (ref.year === null || ref.year === to.year),
  );
}

/** Symmetric: a and b are companions if either lists the other. A bill is never its own companion. */
export function isPair(a: CompanionCandidate, b: CompanionCandidate): boolean {
  if (a.id === b.id) return false;
  if (normalizeCompanionNumber(a.bill_number) === normalizeCompanionNumber(b.bill_number) && a.year === b.year) return false;
  return lists(a, b) || lists(b, a);
}

/**
 * The companion to show for a dead bill: a live one if any (non-archived first, then
 * furthest along); otherwise a dead one, so the card can say the twin failed too.
 */
export function pickCompanion(dead: CompanionCandidate, candidates: CompanionCandidate[]): CompanionCandidate | null {
  const pairs = candidates.filter((c) => isPair(dead, c));
  if (pairs.length === 0) return null;
  pairs.sort(
    (x, y) =>
      Number(x.dead) - Number(y.dead) ||
      Number(x.archived) - Number(y.archived) ||
      statusRank(y.bill_status) - statusRank(x.bill_status),
  );
  return pairs[0];
}

/** Plain-language explainer shown wherever a companion is mentioned. */
export const COMPANION_EXPLAINER =
  'Lawmakers often introduce the same proposal in both chambers at once: a House bill and a matching Senate bill, called companions. Usually only one of the pair keeps moving, so one can stop while the other carries the idea forward.';

/**
 * LIKE pattern for draft-suffixed rows of a bare number ("SB1432" → "SB1432 %"), as
 * some stored bill_numbers still carry "SD2" etc. The space keeps SB20 off SB200.
 */
export function suffixedNumberPattern(bareNumber: string): string {
  return `${bareNumber.replace(/([%_\\])/g, '\\$1')} %`;
}

/**
 * jsonb `@>` probe for "a live bill whose companions list this number". Number only:
 * `@>` is an exact JSON match, and the companion's link year can differ from this
 * bill's year (second year of a biennium), so the year check is left to `isPair`.
 */
export function reverseLookupProbe(billNumber: string | null | undefined): string | null {
  const n = normalizeCompanionNumber(billNumber);
  return n ? JSON.stringify([{ bill_number: n }]) : null;
}

/**
 * The companion's status is a snapshot taken at board load. When the companion is on
 * the same board and someone moves its card, show its card's current status instead.
 * Returns the same object when nothing changes (keeps card memoization cheap).
 */
export function syncCompanionStatus<T extends { companion?: BillCompanion | null }>(
  bill: T,
  statusById: Map<string, string>,
): T {
  const c = bill.companion;
  if (!c) return bill;
  const live = statusById.get(c.id);
  if (!live || live === c.status) return bill;
  return { ...bill, companion: { ...c, status: live } };
}

/** A dead bill whose companion is still alive (or became law): shown in yellow, not as failed. */
export function hasLiveCompanion(bill: { dead: boolean; companion?: { dead: boolean } | null }): boolean {
  return bill.dead && !!bill.companion && !bill.companion.dead;
}

/** "SB456" → "SB 456". */
function spaced(billNumber: string): string {
  return billNumber.replace(/^([A-Z]+)(\d)/i, '$1 $2');
}

export function companionHeadline(c: BillCompanion): string {
  return `${c.enacted ? 'Became law as' : 'Moving as'} ${spaced(c.bill_number)}`;
}
