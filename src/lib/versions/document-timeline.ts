// PURE: the "Drafts and reports" timeline. A committee's report is what turns
// one draft into the next, so each report sits between the draft it came from
// and the draft it made.
import type { BillVersion, CommitteeReport } from '@/types/legislation';
import {
  parseVersionLabel,
  parseVersionLabelFromReport,
  reportCodeNumber,
  sortVersions,
} from '@/lib/versions/bill-versions';
import { committeeFullName, type CommitteeNameMap } from '@/lib/testimony/committees';
import type { VersionComparison } from '@/lib/versions/version-diff';

type HistoryLine = { statustext: string; date: string; chamber?: string | null };

export interface DraftEntry {
  kind: 'draft';
  id: string;
  version: BillVersion;
  /** "House Draft 1", "As introduced". */
  name: string;
  /** Label without the trailing underscore some rows carry. */
  code: string;
  current: boolean;
  /** The draft before this one, for the default comparison. */
  previousId: string | null;
  /** The report that made this draft. */
  madeById: string | null;
}

export interface ReportEntry {
  kind: 'report';
  id: string;
  report: CommitteeReport;
  /** "House Agriculture report", or the report number when the committee is unknown. */
  name: string;
  /** "HSCR 112". */
  code: string;
  /** Date from the official history line that names this report; null when none does. */
  released: string | null;
  /** "Passed with changes, which made House Draft 1." */
  outcome: string;
  /** The draft this report is about. */
  draftId: string | null;
  madeDraft: boolean;
}

export type TimelineEntry = DraftEntry | ReportEntry;

export interface DocumentTimeline {
  /** Newest first. */
  entries: TimelineEntry[];
  /** Reports whose draft we do not have. */
  other: ReportEntry[];
}

const cleanLabel = (label: string) => label.trim().replace(/_+$/, '');

const KIND_NAME = { HD: 'House Draft', SD: 'Senate Draft', CD: 'Conference Draft' } as const;

/** Plain name of a draft: "HB1427_HD1" → "House Draft 1", "HB1427" → "As introduced". */
export function draftName(label: string): string {
  const parsed = parseVersionLabel(cleanLabel(label));
  const base = parsed.draftKind === 'base' ? 'As introduced' : `${KIND_NAME[parsed.draftKind]} ${parsed.draftNum}`;
  if (parsed.amendment) {
    return `${parsed.amendment.chamber === 'H' ? 'House' : 'Senate'} Floor Amendment ${parsed.amendment.num}`;
  }
  return parsed.proposed ? `${base}, proposed` : base;
}

/** "HSCR112" → "HSCR 112". */
function reportCode(report: CommitteeReport): string {
  const raw = report.reportCode ?? cleanLabel(report.label).split('_').pop() ?? report.label;
  return raw.replace(/^([A-Z]+)(\d)/, '$1 $2');
}

/** The kind of draft a report of this chamber makes: HSCR→HD, SSCR→SD, CCR→CD. */
function madeKind(code: string): 'HD' | 'SD' | 'CD' | null {
  if (code.startsWith('HSCR')) return 'HD';
  if (code.startsWith('SSCR')) return 'SD';
  return code.startsWith('CCR') ? 'CD' : null;
}

/** The history line that records this report ("… (Stand. Com. Rep. No. 112)"). */
function historyLine(report: CommitteeReport, code: string, updates: readonly HistoryLine[]): HistoryLine | null {
  const number = reportCodeNumber(report);
  if (number === Number.MAX_SAFE_INTEGER) return null;
  const kind = madeKind(code);
  const re = new RegExp(`${kind === 'CD' ? 'Conf' : 'Stand'}\\.?\\s*Com\\.?\\s*Rep\\.?\\s*No\\.?\\s*${number}(?!\\d)`, 'i');
  const chamber = kind === 'HD' ? 'H' : kind === 'SD' ? 'S' : null;
  return (
    updates.find((u) => re.test(u.statustext) && (!chamber || !u.chamber || u.chamber.toUpperCase().startsWith(chamber))) ??
    null
  );
}

/** The committee(s) a history line says reported the bill ("Reported from AGR (Stand. …"). */
function reportingCommittee(line: string): string | null {
  return /(?:[Rr]eported from|[Cc]ommittee(?:\(s\))? on)\s+([A-Z]{2,4}(?:\/[A-Z]{2,4})*)\b/.exec(line)?.[1] ?? null;
}

function toReportEntry(
  report: CommitteeReport,
  draft: BillVersion | null,
  madeDraft: boolean,
  updates: readonly HistoryLine[],
  names: CommitteeNameMap,
): ReportEntry {
  const raw = reportCode(report);
  const kind = madeKind(raw);
  const line = historyLine(report, raw, updates);
  const committee = line ? reportingCommittee(line.statustext) : null;
  const known = committee?.split('/').every((c) => names[c]);
  let name = raw;
  if (kind === 'CD') name = 'Conference committee report';
  else if (committee && known) {
    const plain = committee.split('/').map((c) => committeeFullName(c, names).replace(/^(?:House|Senate)\s+/i, '')).join(' and ');
    name = `${kind === 'HD' ? 'House' : 'Senate'} ${plain} report`;
  }
  const draftLabel = draft ? draftName(draft.label) : null;
  return {
    kind: 'report',
    id: report.id,
    report,
    name,
    code: raw,
    released: line?.date ?? null,
    outcome: !draftLabel
      ? 'We do not have the draft this report is about.'
      : madeDraft
        ? `Passed with changes, which made ${draftLabel}.`
        : draftLabel === 'As introduced'
          ? 'Passed without changes. The bill moved on as introduced.'
          : `Passed without changes. ${draftLabel} moved on.`,
    draftId: draft?.id ?? null,
    madeDraft,
  };
}

/**
 * All drafts and reports as one list, newest first. A draft's report label
 * names the draft it is attached to; the earliest one from the draft's own
 * chamber made it, and later ones passed it on unchanged.
 */
export function buildDocumentTimeline(
  versions: BillVersion[] | null | undefined,
  reports: CommitteeReport[] | null | undefined,
  updates: readonly HistoryLine[] | null | undefined,
  names: CommitteeNameMap,
): DocumentTimeline {
  const history = updates ?? [];
  const sorted = sortVersions(versions ?? []);
  const byDraft = new Map<string, CommitteeReport[]>();
  const other: ReportEntry[] = [];
  const labels = new Set(sorted.map((v) => cleanLabel(v.label)));
  for (const report of reports ?? []) {
    const label = parseVersionLabelFromReport(cleanLabel(report.label));
    const key = label === null ? null : cleanLabel(label);
    if (key === null || !labels.has(key)) {
      other.push(toReportEntry(report, null, false, history, names));
      continue;
    }
    byDraft.set(key, [...(byDraft.get(key) ?? []), report]);
  }

  // Oldest first, then reversed: report that made it → draft → reports that kept it.
  const oldestFirst: TimelineEntry[] = [];
  sorted.forEach((version, i) => {
    const code = cleanLabel(version.label);
    const { draftKind, proposed, amendment } = parseVersionLabel(code);
    const own = (byDraft.get(code) ?? []).sort((a, b) => reportCodeNumber(a) - reportCodeNumber(b));
    const maker =
      draftKind === 'base' || proposed || amendment
        ? null
        : (own.find((r) => madeKind(reportCode(r)) === draftKind) ?? null);
    if (maker) oldestFirst.push(toReportEntry(maker, version, true, history, names));
    oldestFirst.push({
      kind: 'draft',
      id: version.id,
      version,
      name: draftName(code),
      code,
      current: i === sorted.length - 1,
      previousId: sorted[i - 1]?.id ?? null,
      madeById: maker?.id ?? null,
    });
    // Senate and House number their reports separately; show the draft's own chamber first.
    const rest = own.filter((r) => r !== maker);
    const sameChamber = (r: CommitteeReport) => madeKind(reportCode(r)) === draftKind;
    for (const r of [...rest.filter(sameChamber), ...rest.filter((r) => !sameChamber(r))]) {
      oldestFirst.push(toReportEntry(r, version, false, history, names));
    }
  });

  return { entries: oldestFirst.reverse(), other };
}

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const inWords = (n: number) => NUMBER_WORDS[n] ?? String(n);

/** "Three sections changed: one edited, one removed, one new." */
export function changesSentence(totals: VersionComparison['totals']): string {
  const { added, removed, modified } = totals;
  const count = added + removed + modified;
  if (count === 0) return 'The wording did not change between these drafts.';
  const parts = [
    modified && `${inWords(modified)} edited`,
    removed && `${inWords(removed)} removed`,
    added && `${inWords(added)} new`,
  ].filter(Boolean);
  const words = inWords(count);
  const subject = `${words[0].toUpperCase()}${words.slice(1)} section${count === 1 ? '' : 's'} changed`;
  return parts.length === 1 && count === 1 ? `One section changed: it was ${modified ? 'edited' : removed ? 'removed' : 'added'}.` : `${subject}: ${parts.join(', ')}.`;
}

/**
 * The part of a report worth reading first. Reports open with a page of
 * formula (addressee, session, "Your Committee on …, begs leave to report");
 * the substance starts at "The purpose and intent". Null when there is no text.
 */
export function reportBody(text: string | null | undefined): string | null {
  const trimmed = text?.trim();
  if (!trimmed) return null;
  const at = trimmed.search(/The purpose (?:and intent )?of (?:this|the) (?:measure|bill)/i);
  return at > 0 ? trimmed.slice(at) : trimmed;
}

/** Stored text split into paragraphs; blank lines separate, hard wraps inside one are joined. */
export function toParagraphs(text: string): string[] {
  return text
    .replace(/\r/g, '')
    .split(/\n\s*\n+/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').replace(/[ \t\u00a0]+/g, ' ').trim())
    .filter(Boolean);
}
