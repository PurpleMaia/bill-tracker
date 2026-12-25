'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, FileText, GitCompare } from 'lucide-react';
import { Bone, Bones } from '@/components/ui/bone';
import { Button } from '@/components/ui/button';
import { NewTabHint } from '@/components/ui/new-tab-hint';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useHeldLoading } from '@/hooks/use-held-loading';
import { toPublicCapitolUrl } from '@/lib/core/capitol-url';
import { APPEAR } from '@/lib/core/motion';
import { cn } from '@/lib/core/utils';
import { data } from '@/lib/data-client';
import {
  changesSentence,
  reportBody,
  toParagraphs,
  type DocumentTimeline,
  type DraftEntry,
  type ReportEntry,
  type TimelineEntry,
} from '@/lib/versions/document-timeline';
import type { ChangeFragment, SectionDiff, VersionComparison } from '@/lib/versions/version-diff';
import { LINK, PANEL, SectionTitle, shortDay, Timeline, TimelineItem } from './parts';
import { Summary } from './summary';

const TEXT = 'max-w-[68ch] text-[15px] leading-[25px]';
const FACT = 'max-w-[62ch] text-[15px] leading-[23px]';
const INNER_TITLE = 'font-display text-[17px] font-bold leading-[22px]';
/** Unchanged sections shown in place; more than this are folded. */
const UNCHANGED_SHOWN = 3;

const ERROR_COPY: Record<NonNullable<VersionComparison['error']>, string> = {
  'no-html': 'These drafts cannot be compared, because one of them has no web page.',
  'fetch-failed': 'We could not reach the drafts on the Legislature’s site.',
  'parse-failed': 'We could not read these drafts well enough to compare them.',
  'rate-limited': 'This comparison was asked for too many times just now. Try again in a minute.',
};
/** Errors a second attempt could plausibly resolve. */
const RETRYABLE: ReadonlySet<VersionComparison['error']> = new Set(['fetch-failed', 'rate-limited']);

type Linked = { pdfLink: string | null; htmlLink: string | null };

function documentLink(doc: Linked): { href: string; label: string } | null {
  if (doc.pdfLink) return { href: toPublicCapitolUrl(doc.pdfLink), label: 'Open PDF' };
  return doc.htmlLink ? { href: toPublicCapitolUrl(doc.htmlLink), label: 'Open page' } : null;
}

export interface VersionsTabProps {
  billId: string;
  loading: boolean;
  documents: DocumentTimeline;
  /** The date the bill was introduced, for the first draft. */
  introduced: string | null;
  /** A report still to come: the committee with the next hearing, and its day. */
  awaited: { committee: string; day: string } | null;
  selectedId: string | null;
  /** Phones show the list or the chosen document, not both. */
  opened: boolean;
  onSelect: (id: string) => void;
  onBack: () => void;
}

export function VersionsTab(props: VersionsTabProps) {
  const { billId, loading, documents, introduced, awaited, selectedId, opened, onSelect, onBack } = props;
  const all: TimelineEntry[] = [...documents.entries, ...documents.other];
  const drafts = documents.entries.filter((e): e is DraftEntry => e.kind === 'draft');
  const selected = all.find((e) => e.id === selectedId) ?? drafts[0] ?? all[0];
  const root = useRef<HTMLDivElement>(null);

  // On a phone the list and the document swap places: start the new one at the
  // top, with keyboard focus on it.
  const wasOpened = useRef(opened);
  useEffect(() => {
    if (wasOpened.current === opened) return;
    wasOpened.current = opened;
    if (window.matchMedia('(min-width: 768px)').matches) return;
    root.current?.closest('[data-tab-panel]')?.scrollTo(0, 0);
    root.current?.querySelector<HTMLElement>(opened ? '[data-back]' : '[aria-pressed="true"]')?.focus({ preventScroll: true });
  }, [opened]);

  const dateOf = (entry: DraftEntry) => {
    if (entry.previousId === null) return shortDay(introduced);
    const maker = documents.entries.find((e): e is ReportEntry => e.kind === 'report' && e.id === entry.madeById);
    return shortDay(maker?.released);
  };

  const card = (entry: TimelineEntry) => (
    <DocumentCard
      key={entry.id}
      entry={entry}
      date={entry.kind === 'draft' ? dateOf(entry) : shortDay(entry.released)}
      selected={entry.id === selected?.id}
      onSelect={() => onSelect(entry.id)}
    />
  );

  return (
    <div
      ref={root}
      aria-busy={loading || undefined}
      className="max-md:flex max-md:min-h-full max-md:flex-col md:grid md:h-full md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
    >
      <section className={cn(PANEL, 'bg-paper-sunk max-md:grow md:overflow-y-auto', opened && 'max-md:hidden')}>
        <SectionTitle>Drafts and reports</SectionTitle>
        {loading ? (
          <Bones>
            <Timeline>
              {(['draft', 'report', 'draft'] as const).map((dot, i) => (
                <TimelineItem key={i} dot={dot}>
                  <Bone className="my-1 h-3.5 w-40" />
                  <Bone className="mt-2.5 h-3 w-52" />
                </TimelineItem>
              ))}
            </Timeline>
          </Bones>
        ) : (
          <div className={APPEAR}>
            {all.length === 0 && !awaited && <p className={FACT}>No drafts or reports are on file yet.</p>}
            <Timeline>
              {awaited && (
                <TimelineItem dot="waiting" className="px-3 pb-2 text-sm">
                  <p className="font-bold">{awaited.committee} report</p>
                  <p className="text-ink-muted">Not out yet. The hearing is {awaited.day}.</p>
                </TimelineItem>
              )}
              {documents.entries.map(card)}
            </Timeline>
            {documents.other.length > 0 && (
              <>
                <h4 className={cn(INNER_TITLE, 'mb-3 mt-6')}>Other reports</h4>
                <Timeline>{documents.other.map(card)}</Timeline>
              </>
            )}
          </div>
        )}
      </section>

      <section
        // A new document starts at its top and fades in; the list stays still.
        key={selected?.id ?? 'none'}
        className={cn(PANEL, 'md:overflow-y-auto', !opened && 'max-md:hidden')}
      >
        <p className="mb-4 text-sm md:hidden">
          <button type="button" data-back onClick={onBack} className={cn(LINK, 'inline-flex items-center gap-1.5')}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            All drafts and reports
          </button>
        </p>
        {loading ? (
          <Bones>
            <Bone className="mb-5 h-5 w-64" />
            <TextBones />
          </Bones>
        ) : selected ? (
          <div className={APPEAR}>
            {selected.kind === 'report' ? (
              <ReportPane billId={billId} entry={selected} onSelect={onSelect} />
            ) : selected.previousId ? (
              <DraftPane billId={billId} entry={selected} drafts={drafts} onSelect={onSelect} />
            ) : (
              <FirstDraftPane billId={billId} entry={selected} />
            )}
          </div>
        ) : null}
      </section>
    </div>
  );
}

function DocumentCard({
  entry,
  date,
  selected,
  onSelect,
}: {
  entry: TimelineEntry;
  date: string | null;
  selected: boolean;
  onSelect: () => void;
}) {
  const draft = entry.kind === 'draft';
  const link = documentLink(draft ? entry.version : entry.report);
  const meta = draft
    ? [entry.current && 'Current draft', date].filter(Boolean).join(', ')
    : date && `Released ${date}`;
  return (
    <TimelineItem
      dot={entry.kind}
      className={cn(
        'transition-colors duration-100 hover:shadow-[inset_0_0_0_1px_hsl(var(--rule-strong))] has-[[aria-pressed]:focus-visible]:ring-2 has-[[aria-pressed]:focus-visible]:ring-ring',
        selected && 'md:bg-ulu-100 md:shadow-[inset_0_0_0_2px_hsl(var(--ulu))] md:hover:shadow-[inset_0_0_0_2px_hsl(var(--ulu))]',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <h4 className={draft ? INNER_TITLE : 'text-[15px] font-bold leading-5'}>
          <button
            type="button"
            aria-pressed={selected}
            onClick={onSelect}
            className="text-left before:absolute before:inset-0 focus-visible:outline-none"
          >
            {entry.name}
          </button>
        </h4>
        {link && (
          <a href={link.href} target="_blank" rel="noopener noreferrer" className={cn(LINK, 'relative shrink-0 text-sm')}>
            {link.label}
            <span className="sr-only"> of {entry.name}</span>
            <NewTabHint />
          </a>
        )}
      </div>
      <p className="mt-0.5 flex flex-wrap gap-x-2 text-[13px] leading-[18px]">
        {entry.name !== entry.code && <span className="docket">{entry.code}</span>}
        {meta && <span>{meta}</span>}
      </p>
      {!draft && <p className="mt-1 text-sm">{entry.outcome}</p>}
      <span aria-hidden="true" className={cn(LINK, 'mt-2 block w-fit text-sm md:hidden')}>
        {!draft ? 'Read the report' : entry.previousId ? 'See what changed' : 'Read the bill'}
      </span>
    </TimelineItem>
  );
}

function DraftPane({
  billId,
  entry,
  drafts,
  onSelect,
}: {
  billId: string;
  entry: DraftEntry;
  drafts: DraftEntry[];
  onSelect: (id: string) => void;
}) {
  const [olderId, setOlderId] = useState(entry.previousId!);
  // A comparison only reads one way, so only earlier drafts are offered.
  const earlier = drafts.slice(drafts.findIndex((d) => d.id === entry.id) + 1);
  const comparison = useQuery({
    queryKey: ['bill-compare', billId, olderId, entry.id],
    queryFn: () => data.bills.compareVersions({ billId, olderId, newerId: entry.id }),
    retry: false,
    // Drafts never change once filed; a failed comparison is worth another try.
    staleTime: (query) => (query.state.data?.error ? 0 : Infinity),
  });
  const loading = useHeldLoading(comparison.isFetching && (!comparison.data || !!comparison.data.error));
  const result = comparison.data;
  const error: VersionComparison['error'] = comparison.isError ? 'fetch-failed' : (result?.error ?? null);
  const changed = result?.sections.filter((s) => s.kind !== 'unchanged') ?? [];
  const same = result?.sections.filter((s) => s.kind === 'unchanged') ?? [];

  return (
    <>
      <SectionTitle>What changed in {entry.name}</SectionTitle>
      <div className="flex flex-wrap items-center gap-2 text-[15px] leading-[23px]">
        <span id="compared-with">Compared with</span>
        <Select value={olderId} onValueChange={setOlderId}>
          <SelectTrigger aria-labelledby="compared-with" className="h-8 w-auto gap-1.5 border-rule-strong bg-paper-raised px-3 text-sm font-semibold">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {earlier.map((d) => (
              <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="mt-3" aria-busy={loading || undefined}>
        {loading ? (
          <Bones><Bone className="my-1.5 h-3 w-80 max-w-full" /></Bones>
        ) : (
          <p className={cn(FACT, APPEAR)} role={error ? 'alert' : undefined}>
            {error ? ERROR_COPY[error] : result && changesSentence(result.totals)}
            {error && RETRYABLE.has(error) && (
              <>
                {' '}
                <button type="button" className={LINK} onClick={() => void comparison.refetch()}>Try again</button>
              </>
            )}
          </p>
        )}
      </div>

      <Summary
        key={olderId}
        kind="changes"
        id={`${olderId}:${entry.id}`}
        write={
          !loading && !error && changed.length > 0
            ? () => data.summaries.summarizeDiff({ billId, olderId, newerId: entry.id })
            : null
        }
      >
        {entry.madeById && (
          <Button variant="act" size="xs" className="px-3 text-sm" onClick={() => onSelect(entry.madeById!)}>
            <FileText aria-hidden="true" />
            Read the report
          </Button>
        )}
      </Summary>

      {loading ? (
        <Bones className="mt-6"><TextBones /></Bones>
      ) : error ? (
        <FullText title={entry.name} text={entry.version.originalText} doc={entry.version} noun="draft" />
      ) : (
        <div key={`changes-${olderId}`} className={APPEAR}>
          {changed.map((section) => (
            <div key={section.sectionNumber} className="mt-6">
              <h4 className="text-[15px] font-bold leading-[23px]">{sectionTitle(section)}</h4>
              <p className={cn(TEXT, 'mt-1')}>
                {section.fragments.map((fragment, i) => (
                  <Fragment key={i} fragment={fragment} />
                ))}
              </p>
            </div>
          ))}
          {changed.length > 0 && (
            <p className="mt-6 text-[13px] leading-[18px] text-ink-muted">
              Underlined words were added and struck words were removed.
            </p>
          )}
          {result?.parseIncomplete && (
            <p className={cn(FACT, 'mt-3')}>We could not read some sections, so they are not shown here.</p>
          )}
          {same.length > 0 && <Unchanged sections={same} />}
        </div>
      )}
    </>
  );
}

function sectionTitle({ sectionNumber, kind }: SectionDiff): string {
  const did = { modified: 'edited', removed: 'removed', added: 'new', unchanged: 'not changed' }[kind];
  return `Section ${sectionNumber}, ${did}`;
}

/** Underline and strike-through carry the meaning as well as colour. */
function Fragment({ fragment: { kind, text } }: { fragment: ChangeFragment }) {
  if (kind === 'added') {
    return (
      <>
        <ins className="bg-kalo-100 px-0.5 text-kalo underline"><span className="sr-only">added: </span>{text}</ins>{' '}
      </>
    );
  }
  if (kind === 'removed') {
    return (
      <>
        <del className="bg-lehua-100 px-0.5 text-lehua line-through"><span className="sr-only">removed: </span>{text}</del>{' '}
      </>
    );
  }
  if (kind === 'modified') {
    return (
      <>
        <span className="bg-sand px-0.5"><span className="sr-only">changed: </span>{text}</span>{' '}
      </>
    );
  }
  return <>{text} </>;
}

function Unchanged({ sections }: { sections: SectionDiff[] }) {
  const [open, setOpen] = useState(sections.length <= UNCHANGED_SHOWN);
  return (
    <div className="mt-6 border-t border-rule pt-6">
      <h4 className={INNER_TITLE}>Sections that did not change</h4>
      {open ? (
        sections.map((s) => (
          <p key={s.sectionNumber} className={cn(TEXT, 'mt-3')}>
            <b className="font-bold">Section {s.sectionNumber}.</b> {s.fragments.map((f) => f.text).join(' ')}
          </p>
        ))
      ) : (
        <button type="button" className={cn(LINK, 'mt-3 text-sm')} onClick={() => setOpen(true)}>
          Show the {sections.length} sections that did not change
        </button>
      )}
    </div>
  );
}

function ReportPane({ billId, entry, onSelect }: { billId: string; entry: ReportEntry; onSelect: (id: string) => void }) {
  const { report } = entry;
  const day = shortDay(entry.released);
  const body = reportBody(report.originalText);
  const did = entry.outcome.replace(/^Passed with/, 'The committee passed the bill with').replace(/^Passed without/, 'The committee passed the bill without');
  return (
    <>
      <SectionTitle>{entry.name}</SectionTitle>
      <p className={FACT}>{day && `Released ${day}. `}{did}</p>
      <Summary
        kind="report"
        id={report.id}
        saved={report.aiSummary}
        write={body ? () => data.summaries.summarizeDocument({ target: 'report', billId, id: report.id }) : null}
      >
        {entry.madeDraft && entry.draftId && (
          <Button variant="act" size="xs" className="px-3 text-sm" onClick={() => onSelect(entry.draftId!)}>
            <GitCompare aria-hidden="true" />
            See what changed
          </Button>
        )}
      </Summary>
      <FullText title="The report" text={body} doc={report} noun="report" />
    </>
  );
}

function FirstDraftPane({ billId, entry }: { billId: string; entry: DraftEntry }) {
  const { version } = entry;
  return (
    <>
      <SectionTitle>{entry.name}</SectionTitle>
      <p className={FACT}>The first draft we have. There is no earlier one to compare it with.</p>
      <Summary
        kind="bill"
        id={version.id}
        saved={version.aiSummary}
        write={
          version.originalText?.trim()
            ? () => data.summaries.summarizeDocument({ target: 'version', billId, id: version.id })
            : null
        }
      />
      <FullText title="The bill" text={version.originalText} doc={version} noun="bill" />
    </>
  );
}

/** The official words, or the way to them when we hold no text. */
function FullText({ title, text, doc, noun }: { title: string; text: string | null; doc: Linked; noun: string }) {
  const link = documentLink(doc);
  return (
    <div className="mt-6 border-t border-rule pt-6">
      {text?.trim() ? (
        <>
          <h4 className={INNER_TITLE}>{title}</h4>
          {toParagraphs(text).map((p, i) => (
            <p key={i} className={cn(TEXT, 'mt-3 break-words')}>{p}</p>
          ))}
        </>
      ) : (
        <>
          <p className={FACT}>We do not have the text of this {noun} yet.</p>
          {link && (
            <Button asChild variant="outline" className="mt-3">
              <a href={link.href} target="_blank" rel="noopener noreferrer">
                <FileText aria-hidden="true" />
                {link.label}
                <NewTabHint />
              </a>
            </Button>
          )}
        </>
      )}
    </div>
  );
}

function TextBones() {
  return (
    <>
      {['w-32', 'w-full', 'w-11/12', 'w-2/3', 'mt-8 w-28', 'w-full', 'w-3/4'].map((w, i) => (
        <Bone key={i} className={cn('mb-[13px] h-3 max-w-[68ch]', w)} />
      ))}
    </>
  );
}
