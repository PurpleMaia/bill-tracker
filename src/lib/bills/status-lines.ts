import type { BillStatus } from '@/db/types';

/**
 * Pure readers of a bill's scraped status lines (`status_updates.statustext`),
 * used by the one-off session cleanup scripts. No DB access.
 *
 * Status lines carry only a calendar date (M/D/YYYY, no time or sequence), so
 * these functions avoid depending on the order of same-day lines.
 */

export interface DatedStatusLine {
  statustext: string;
  date: string;
}

const LAW_WITHOUT_SIGNATURE = /became law without/i;
// "Act 012, on 04/22/2025 (Gov. Msg. No. 1112)." The anchored form keeps
// lines that merely mention an older Act ("relating to Act 310") out.
const ACT = /^\s*Act\s+\d+\b/i;
const VETO = /\bVetoed\b|intent to veto/i;
const TRANSMITTED = /Enrolled to Governor|Transmitted to (the )?Governor/i;

/**
 * The end-of-session status a bill's lines prove, or null when they show no
 * governor-stage outcome. Every line is checked, and the strongest outcome
 * wins regardless of order: a bill that was on the intent-to-veto list and
 * later became law is law, and "Became law without the Governor's signature,
 * Act 260, …" is lawWithoutSignature even though it also names an Act.
 */
export function finalStatusFromLines(lines: { statustext: string }[]): BillStatus | null {
  const texts = lines.map((l) => l.statustext ?? '');
  if (texts.some((t) => LAW_WITHOUT_SIGNATURE.test(t))) return 'lawWithoutSignature';
  if (texts.some((t) => ACT.test(t))) return 'governorSigns';
  if (texts.some((t) => VETO.test(t))) return 'vetoList';
  if (texts.some((t) => TRANSMITTED.test(t))) return 'transmittedGovernor';
  return null;
}

/** True when a bill has both a veto line and an Act line (e.g. a veto override) — worth a manual look. */
export function hasVetoAndAct(lines: { statustext: string }[]): boolean {
  const texts = lines.map((l) => l.statustext ?? '');
  return texts.some((t) => VETO.test(t)) && texts.some((t) => ACT.test(t));
}

// "Referred to AGR, CPC, FIN, referral sheet 1"
// "Re-referred to HLT/CPN, WAM."
// Only lines that START with the referral: "Passed Second Reading … and
// referred to the committee(s) on FIN" moves the bill along its existing
// referral and is not a new one.
const REFERRAL = /^\s*(Re-)?referred to\s+(.*)$/i;
const COMMITTEE_TOKEN = /^[A-Z]{2,4}(?:\/[A-Z]{2,4})*$/;

/** Parses one referral line into a committee_assignment string ("AGR, CPC/JDC, FIN"), or null. */
export function parseReferralLine(text: string): { assignment: string; reReferral: boolean } | null {
  const m = REFERRAL.exec(text);
  if (!m) return null;
  const rest = m[2].replace(/,?\s*referral sheet.*$/i, '').replace(/\.\s*$/, '');
  const tokens = rest.split(',').map((t) => t.trim()).filter(Boolean);
  if (tokens.length === 0 || !tokens.every((t) => COMMITTEE_TOKEN.test(t))) return null;
  return { assignment: tokens.join(', '), reReferral: !!m[1] };
}

function dayValue(date: string): number {
  const t = new Date(date).getTime();
  return Number.isNaN(t) ? -Infinity : t;
}

export type LatestReferral =
  | { kind: 'found'; assignment: string; date: string }
  | { kind: 'none' }
  | { kind: 'ambiguous'; candidates: string[]; date: string };

/**
 * The committee assignment from a bill's most recent referral line.
 * On the latest day with referral lines, a re-referral beats a plain referral.
 * If that still leaves different assignments on the same day, their order
 * can't be known, so the result is `ambiguous` and the caller should leave
 * the bill alone.
 */
export function latestReferral(lines: DatedStatusLine[]): LatestReferral {
  const parsed = lines
    .map((l) => ({ line: l, ref: parseReferralLine(l.statustext ?? '') }))
    .filter((p): p is { line: DatedStatusLine; ref: NonNullable<ReturnType<typeof parseReferralLine>> } => p.ref !== null);
  if (parsed.length === 0) return { kind: 'none' };

  const latestDay = Math.max(...parsed.map((p) => dayValue(p.line.date)));
  let sameDay = parsed.filter((p) => dayValue(p.line.date) === latestDay);
  if (sameDay.some((p) => p.ref.reReferral)) sameDay = sameDay.filter((p) => p.ref.reReferral);

  const candidates = Array.from(new Set(sameDay.map((p) => p.ref.assignment)));
  const date = sameDay[0].line.date;
  if (candidates.length > 1) return { kind: 'ambiguous', candidates, date };
  return { kind: 'found', assignment: candidates[0], date };
}
