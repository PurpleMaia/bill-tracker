import { isVersionSummaryOutdated } from '@/lib/ai/prompt-versions';

/**
 * Turns a stored AI summary into display parts. Pure, and deliberately tiny:
 * the only markup honored is **bold**, plus the labelled sections a bill-version
 * summary is written in (prompt v6+):
 *
 *   What this bill does:            -> paragraphs
 *   Who this affects:               -> affects (one cited line per group, v7+)
 *   What changed from current law:  -> changes (one "previously… now…" each)
 *   Description check: <sentence>   -> descriptionCheck
 *   Things to know:                 -> terms ("Key terms:" before prompt v4)
 *
 * Text before any heading is the summary, so older flat summaries and committee
 * report summaries still parse. No HTML is ever produced from model output, so
 * nothing it writes can inject markup — components render segments as text.
 */

export interface SummarySegment {
  text: string;
  bold: boolean;
}

export interface SummaryTerm {
  term: string;
  definition: string;
}

/** One "Who this affects" line: a group and what the text does to or for it. */
export interface SummaryAffected {
  group: string;
  /** Ends with the bill section it comes from, e.g. "(§4)". */
  effect: string;
}

export interface SummaryDisplay {
  /** "What this bill does": paragraphs, each a run of plain and bold segments. */
  paragraphs: SummarySegment[][];
  /**
   * "Who this affects". Only lines that cite a bill section are kept — the
   * prompt requires one, and an uncited claim about who is affected is exactly
   * the kind a reader cannot check.
   */
  affects: SummaryAffected[];
  /** "What changed from current law": one bullet each, with bold segments. */
  changes: SummarySegment[][];
  /** Where the official description claims something the text does not support. */
  descriptionCheck: string | null;
  /** Plain-language explanations of names and concepts the summary uses. */
  terms: SummaryTerm[];
}

type SectionKey = 'summary' | 'affects' | 'changes' | 'check' | 'terms';

const SECTION_NAMES: Array<[RegExp, SectionKey]> = [
  [/^what this bill does$/i, 'summary'],
  [/^who this (?:bill )?affects$/i, 'affects'],
  [/^what changed from current law$/i, 'changes'],
  [/^(?:official )?description check$/i, 'check'],
  [/^(?:things to know|key terms)$/i, 'terms'],
];

/** Every heading name, lowercase — used to spot a heading cut off mid-word. */
const HEADING_WORDS = ['what this bill does:', 'who this affects:', 'what changed from current law:', 'description check:', 'things to know:', 'key terms:'];

// A heading line, optionally bolded or "#"-prefixed. The colon may be followed
// by inline content (the description check is one line: "Description check: …").
const HEADING_LINE = /^\s*(?:#{1,6}\s*)?\**\s*([a-z][a-z ]*?)\s*(?:\**\s*:\s*\**|\**\s*$)\s*(.*)$/i;
const BULLET = /^\s*(?:[-*•]|\d+[.)])\s+/;

function matchHeading(line: string): { key: SectionKey; rest: string } | null {
  const m = HEADING_LINE.exec(line);
  if (!m) return null;
  const found = SECTION_NAMES.find(([re]) => re.test(m[1].trim()));
  return found ? { key: found[1], rest: m[2].trim() } : null;
}

function toSegments(paragraph: string): SummarySegment[] {
  const segments: SummarySegment[] = [];
  const re = /\*\*(.+?)\*\*/g;
  let last = 0;
  for (let m = re.exec(paragraph); m; m = re.exec(paragraph)) {
    if (m.index > last) segments.push({ text: paragraph.slice(last, m.index), bold: false });
    segments.push({ text: m[1], bold: true });
    last = m.index + m[0].length;
  }
  if (last < paragraph.length) segments.push({ text: paragraph.slice(last), bold: false });
  return segments;
}

function parseTerms(lines: string[]): SummaryTerm[] {
  const terms: SummaryTerm[] = [];
  for (const raw of lines) {
    if (!BULLET.test(raw)) continue;
    const line = raw.replace(BULLET, '').trim();
    // Split on the first colon that sits outside the term's own bold markers.
    const match = line.match(/^\**(.+?)\**\s*:\s*(.+)$/);
    if (!match) continue;
    const term = match[1].replace(/\*+/g, '').trim();
    const definition = match[2].replace(/\*\*(.+?)\*\*/g, '$1').trim();
    if (term && definition) terms.push({ term, definition });
  }
  return terms;
}

/** A citation of a bill section: "(§4)", "(§§2-3)", "(§4, §7)". */
const SECTION_CITATION = /\(\s*§/;

function parseAffects(lines: string[]): SummaryAffected[] {
  const affects: SummaryAffected[] = [];
  for (const item of bulletItems(lines)) {
    const plain = item.replace(/\*\*(.+?)\*\*/g, '$1');
    const match = plain.match(/^\**(.+?)\**\s*:\s*(.+)$/);
    if (!match) continue;
    const group = match[1].replace(/\*+/g, '').trim();
    const effect = match[2].trim();
    if (group && effect && SECTION_CITATION.test(effect)) affects.push({ group, effect });
  }
  return affects;
}

/** Bullet lines as items, joining a wrapped bullet's continuation lines. */
function bulletItems(lines: string[]): string[] {
  const items: string[] = [];
  for (const raw of lines) {
    if (!raw.trim()) continue;
    if (BULLET.test(raw)) items.push(raw.replace(BULLET, '').trim());
    // A wrapped bullet continues on the next line.
    else if (items.length > 0) items[items.length - 1] += ` ${raw.trim()}`;
    else items.push(raw.trim());
  }
  return items.filter(Boolean);
}

function parseBullets(lines: string[]): SummarySegment[][] {
  return bulletItems(lines).map(toSegments);
}

function splitSections(text: string): Record<SectionKey, string[]> {
  const sections: Record<SectionKey, string[]> = { summary: [], affects: [], changes: [], check: [], terms: [] };
  let current: SectionKey = 'summary';
  for (const line of text.split('\n')) {
    const heading = matchHeading(line);
    if (heading) {
      current = heading.key;
      if (heading.rest) sections[current].push(heading.rest);
      continue;
    }
    sections[current].push(line);
  }
  return sections;
}

export function parseSummaryDisplay(text: string): SummaryDisplay {
  const sections = splitSections(text);

  const paragraphs = sections.summary
    .join('\n')
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean)
    .map(toSegments);

  const check = sections.check.join(' ').replace(/\s+/g, ' ').replace(/\*\*(.+?)\*\*/g, '$1').trim();
  // A model told to omit the line sometimes writes "None." instead.
  const descriptionCheck = check && !/^(none|n\/a|no issues?)\.?$/i.test(check) ? check : null;

  return {
    paragraphs,
    affects: parseAffects(sections.affects),
    changes: parseBullets(sections.changes),
    descriptionCheck,
    terms: parseTerms(sections.terms),
  };
}

/** The "What this bill does" text, plain (bold markers and other sections removed). */
export function summaryPlainText(text: string): string {
  return parseSummaryDisplay(text)
    .paragraphs.map((p) => p.map((s) => s.text).join(''))
    .join('\n\n');
}

// A line that finishes a sentence: ends in . ! ? or ) (a "(§4)" citation),
// ignoring closing bold markers and quotes.
function endsComplete(line: string): boolean {
  return /[.!?)]$/.test(line.trim().replace(/[*"'”’]+$/, ''));
}

function lastLine(text: string): string {
  const lines = text.trim().split('\n');
  return lines[lines.length - 1] ?? '';
}

/**
 * Whether a summary stops mid-sentence — the model ran out of output tokens.
 * Used to offer "Update summary" on a cached summary that was saved cut off.
 */
export function summaryLooksTruncated(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.length > 0 && !endsComplete(lastLine(trimmed));
}

/**
 * Repairs a summary the model was cut off writing. An unfinished trailing list
 * item (a change, a term) or description check is dropped, as is a heading left
 * with nothing under it or cut off mid-word; the rest is kept. Returns null when
 * the "What this bill does" text itself was cut off — that is not worth saving,
 * and the caller should report a failure so it can be retried.
 */
export function trimTruncatedSummary(text: string): string | null {
  const trimmed = text.trim();
  if (!summaryLooksTruncated(trimmed)) return trimmed;

  const lines = trimmed.split('\n');
  const last = lines[lines.length - 1];
  const heading = matchHeading(last);
  const tail = last.replace(/[*#]/g, '').trim().toLowerCase();
  const droppable =
    BULLET.test(last) ||
    heading?.key === 'check' ||
    (tail.length > 0 && HEADING_WORDS.some((h) => h.startsWith(tail)));
  if (!droppable) return null;
  lines.pop();

  // Drop blank lines and headings left with nothing under them.
  while (lines.length > 0) {
    const end = lines[lines.length - 1];
    const h = matchHeading(end);
    if (!end.trim() || (h && !h.rest)) lines.pop();
    else break;
  }

  const kept = lines.join('\n').trim();
  if (!kept || summaryLooksTruncated(kept)) return null;
  if (parseSummaryDisplay(kept).paragraphs.length === 0) return null;
  return kept;
}

/**
 * Whether a "Generate & view" user may regenerate a cached version summary:
 * only when it came from an older prompt or was saved cut off. The server
 * checks this too, so refresh can never re-bill a good, current summary.
 */
export function canRefreshVersionSummary(
  summary: string | null | undefined,
  promptVersion: string | null | undefined,
): boolean {
  if (!summary) return false;
  return isVersionSummaryOutdated(promptVersion) || summaryLooksTruncated(summary);
}
