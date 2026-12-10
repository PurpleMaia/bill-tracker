import { isVersionSummaryOutdated } from '@/lib/ai/prompt-versions';

/**
 * Turns a stored AI summary into display parts. Pure, and deliberately tiny:
 * the only markup honored is **bold**, plus a trailing "Things to know:" list
 * (called "Key terms:" before prompt v4 — both are accepted). No
 * HTML is ever produced from model output, so nothing it writes can inject
 * markup — components render the segments as plain text.
 */

export interface SummarySegment {
  text: string;
  bold: boolean;
}

export interface SummaryTerm {
  term: string;
  definition: string;
}

export interface SummaryDisplay {
  /** Paragraphs, each a run of plain and bold segments. */
  paragraphs: SummarySegment[][];
  /** Plain-language explanations of names and concepts the summary uses. */
  terms: SummaryTerm[];
}

// A "Things to know:" (or pre-v4 "Key terms:") heading on its own line, optionally bolded.
const TERMS_HEADING = /^\s*\**\s*(?:things to know|key terms)\s*:?\s*\**\s*:?\s*$/im;
const BULLET = /^\s*(?:[-*•]|\d+[.)])\s+/;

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

function parseTerms(block: string): SummaryTerm[] {
  const terms: SummaryTerm[] = [];
  for (const raw of block.split('\n')) {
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

export function parseSummaryDisplay(text: string): SummaryDisplay {
  const heading = TERMS_HEADING.exec(text);
  const body = heading ? text.slice(0, heading.index) : text;
  const terms = heading ? parseTerms(text.slice(heading.index + heading[0].length)) : [];

  const paragraphs = body
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean)
    .map(toSegments);

  return { paragraphs, terms };
}

/** The summary as plain text (bold markers and "Things to know" removed). */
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
 * Repairs a summary the model was cut off writing. An unfinished trailing key
 * term (or a half-written "Things to know" heading) is dropped; the rest is kept.
 * Returns null when the summary body itself was cut off — that is not worth
 * saving, and the caller should report a failure so it can be retried.
 */
export function trimTruncatedSummary(text: string): string | null {
  const trimmed = text.trim();
  if (!summaryLooksTruncated(trimmed)) return trimmed;

  const heading = TERMS_HEADING.exec(trimmed);
  if (heading) {
    const body = trimmed.slice(0, heading.index).trim();
    if (!body || summaryLooksTruncated(body)) return null;
    const termLines = trimmed
      .slice(heading.index + heading[0].length)
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    termLines.pop(); // the unfinished one
    const complete = termLines.filter((l) => BULLET.test(l) && endsComplete(l));
    return complete.length > 0 ? `${body}\n\n${heading[0].trim()}\n${complete.join('\n')}` : body;
  }

  // No full heading: the cut may have landed inside the heading itself.
  const paragraphs = trimmed.split(/\n\s*\n/);
  const tail = (paragraphs.pop() ?? '').replace(/\*/g, '').trim().toLowerCase();
  const rest = paragraphs.join('\n\n').trim();
  const partialHeading = tail && ['things to know:', 'key terms:'].some((h) => h.startsWith(tail));
  if (partialHeading && rest && !summaryLooksTruncated(rest)) return rest;
  return null;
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
