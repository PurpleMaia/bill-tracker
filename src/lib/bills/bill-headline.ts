import { parseVersionLabel, sortVersions } from '@/lib/versions/bill-versions';

/**
 * Plain-language bill headlines. Pure — no DB, no AI calls.
 *
 * A bill's official title ("RELATING TO TAXATION.") names a topic, not what the
 * bill does. When someone has generated an AI summary of the bill's latest
 * version, its headline (what the bill changes) leads the card and the title
 * becomes a small topic label; otherwise the card shows the cleaned title with
 * the Legislature's description under it.
 */

/** Longest AI headline accepted; a longer one means the model ignored the format. */
export const HEADLINE_MAX_CHARS = 120;

// Words that end with a period but do not end a sentence. Compared lowercased,
// without the period.
const ABBREVIATIONS = new Set([
  'no', 'nos', 'dept', 'haw', 'rev', 'stat', 'stats', 'sec', 'secs', 'ch', 'art',
  'inc', 'co', 'corp', 'ltd', 'st', 'mr', 'ms', 'mrs', 'dr', 'jr', 'sr', 'vs',
  'e.g', 'i.e', 'etc', 'approx', 'gov', 'u.s', 'h.b', 's.b', 'h.r', 'h.d', 's.d',
]);

// The draft marker the Legislature appends to an amended description, e.g. "(HD1)".
const DRAFT_MARKER = /\s*\((?:HD|SD|CD)\d+\)\s*$/i;

function endsWithAbbreviation(chunk: string): boolean {
  // The token right before the sentence-ending period.
  const token = chunk.match(/(\S+)\.$/)?.[1];
  if (!token) return false;
  const bare = token.replace(/^[("'\[]+/, '').toLowerCase();
  // Single letters and dotted initials ("H", "U.S", "H.B") are not sentence ends.
  if (/^[a-z](\.[a-z])*$/.test(bare)) return true;
  return ABBREVIATIONS.has(bare);
}

/** Splits text into sentences, without breaking on abbreviations or numbers. */
function splitSentences(text: string): string[] {
  // Candidate boundaries: ., ! or ? followed by whitespace and a capital,
  // digit, quote or parenthesis. "$1.5" has no whitespace after its period.
  const parts = text.split(/(?<=[.!?])\s+(?=["'(\[A-Z0-9])/);
  const sentences: string[] = [];
  for (const part of parts) {
    const prev = sentences[sentences.length - 1];
    if (prev !== undefined && endsWithAbbreviation(prev)) {
      sentences[sentences.length - 1] = `${prev} ${part}`;
    } else {
      sentences.push(part);
    }
  }
  return sentences.map((s) => s.trim()).filter(Boolean);
}

/**
 * The description's first sentence (the card headline) and everything after it.
 * The trailing draft marker ("(HD1)") is dropped: it is a version label, not part
 * of what the bill does.
 */
export function splitDescription(
  description: string | null | undefined,
): { headline: string | null; rest: string | null } {
  const text = (description ?? '').replace(DRAFT_MARKER, '').trim();
  if (!text) return { headline: null, rest: null };
  const [first, ...others] = splitSentences(text);
  return { headline: first ?? null, rest: others.length > 0 ? others.join(' ') : null };
}

/**
 * The official title as a short topic label: "RELATING TO FARM-TO-SCHOOL
 * PROCUREMENT." → "Farm-To-School Procurement". Null when nothing is left.
 */
export function formatTopicLabel(title: string | null | undefined): string | null {
  const cleaned = (title ?? '').trim().replace(/^relating to\b\s*/i, '').replace(/\.+$/, '').trim();
  if (!cleaned) return null;
  return cleaned.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * The version that represents the bill as it stands now: the last full draft in
 * legislative order. "_PROPOSED" working drafts and floor amendments (HFA/SFA)
 * are not the whole bill, so they are skipped unless nothing else exists.
 */
export function pickLatestVersion<T extends { label: string }>(versions: T[] | null | undefined): T | null {
  if (!Array.isArray(versions) || versions.length === 0) return null;
  const ordered = sortVersions(versions);
  const full = ordered.filter((v) => {
    const p = parseVersionLabel(v.label);
    return !p.proposed && !p.amendment;
  });
  const pool = full.length > 0 ? full : ordered;
  return pool[pool.length - 1] ?? null;
}

export type CardHeadlineSource = 'nickname' | 'ai' | 'title' | 'description';

/**
 * What a card shows as its headline, and where it came from. Order: the
 * viewer's own nickname → the latest version's shared AI headline → the
 * cleaned "RELATING TO" title → the description's first sentence (only when
 * there is no title). Cards show the description under every headline except
 * an AI one, which already says what the bill does.
 *
 * `ai_headline` must already be gated for the viewer: the server omits it for
 * people who turned AI off.
 */
export function getCardHeadline(bill: {
  nickname?: string | null;
  ai_headline?: string | null;
  description?: string | null;
  bill_title?: string | null;
}): { text: string | null; source: CardHeadlineSource } {
  const nickname = bill.nickname?.trim();
  if (nickname) return { text: nickname, source: 'nickname' };

  const ai = bill.ai_headline?.trim();
  if (ai) return { text: ai, source: 'ai' };

  const title = formatTopicLabel(bill.bill_title);
  if (title) return { text: title, source: 'title' };

  return { text: splitDescription(bill.description).headline, source: 'description' };
}

/**
 * Splits the version-summary model output into its headline and summary. The
 * prompt asks for a first line "Headline: …" then the summary; output without
 * that line (older prompt, model drift) keeps everything as the summary.
 */
export function parseVersionSummaryOutput(raw: string): { headline: string | null; summary: string } {
  const text = raw.trim();
  const match = text.match(/^\**\s*headline\s*:\s*\**\s*(.*?)\s*(?:\r?\n|$)/i);
  if (!match) return { headline: null, summary: text };

  const headline = match[1].replace(/\*+/g, '').replace(/^["'“”]+|["'“”]+$/g, '').trim();
  const summary = text.slice(match[0].length).trim();
  const valid = headline.length > 0 && headline.length <= HEADLINE_MAX_CHARS;
  return { headline: valid ? headline : null, summary };
}
