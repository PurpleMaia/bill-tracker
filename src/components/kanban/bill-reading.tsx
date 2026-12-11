'use client';

import { useState, type ReactNode } from 'react';
import { ChevronRight, Info, MessageSquareQuote, Sparkles } from 'lucide-react';
import { AiSummaryCta } from '@/components/llm/ai-summary-cta';
import { SummarySegments } from '@/components/llm/rich-summary';
import { AnimatedHeight } from '@/components/ui/animated-height';
import {
  canRefreshVersionSummary,
  parseSummaryDisplay,
  summaryLooksTruncated,
} from '@/lib/ai/summary-display';
import { useAiPreference } from '@/hooks/use-ai-preference';
import { pickLatestVersion } from '@/lib/bills/bill-headline';
import { data } from '@/lib/data-client';
import { SummarizeButton } from '@/components/llm/summarize-button';
import { summaryStages } from '@/lib/ai/summary-stages';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/core/utils';
import type { BillVersion } from '@/types/legislation';

/** Rough length past which a 4-line clamp would actually cut text on a phone. */
const CLAMP_THRESHOLD = 220;

interface BillReadingProps {
  billId: string;
  /** The Legislature's description — shown in full when there is no AI summary. */
  description: string | null | undefined;
  /** The bill's versions; the LATEST one's shared AI summary fills the column. */
  versions: BillVersion[];
  /** Called after this viewer generates the latest version's summary. */
  onSummarized?: (versionId: string, summary: string, headline: string | null) => void;
}

/** Label for one of the column's question-shaped sections. */
function SectionLabel({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h3 id={id} className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
      {children}
    </h3>
  );
}

/**
 * The bill details dialog's reading column — what the bill says, as opposed to
 * the status-and-actions column beside it. Every section comes from the AI
 * summary of the bill's LATEST version (prompt v6 writes them as labelled
 * sections; see parseSummaryDisplay):
 *
 *   1. What this bill does — a short overview, plus a description check when
 *      the official description claims something the text does not support.
 *   2. What's contested and who said what — collapsible. Testimony is not
 *      collected yet, so it says so; the version note says which draft it
 *      will describe.
 *   3. Who this affects — one line per directly affected group, each citing
 *      the bill section it comes from (uncited lines are dropped by the parser).
 *   4. What changed from current law — "Previously…; now…" bullets.
 *   5. Things to know — the glossary.
 *   One AI notice closes the card, since every section is AI-written.
 *
 * Without a summary (none generated, or AI off) the official description fills
 * "What this bill does" and the AI-only sections are left out. An older
 * version's summary is never shown: after an amendment it would describe a
 * bill that no longer exists.
 */
export function BillReading({ billId, description, versions, onSummarized }: BillReadingProps) {
  const { canView, canGenerate } = useAiPreference();
  const latest = pickLatestVersion(versions);
  const aiSummary = canView ? latest?.aiSummary ?? null : null;
  const official = description?.trim() || null;
  // The version this viewer just summarized: only that summary animates in,
  // so a cached one doesn't replay the reveal every time the bill is opened.
  const [justSummarized, setJustSummarized] = useState<string | null>(null);

  const display = aiSummary ? parseSummaryDisplay(aiSummary) : null;
  const animate = !!latest && latest.id === justSummarized;
  const fadeIn = animate && 'animate-fade-in-slow motion-reduce:animate-none';

  return (
    // One card, sections split by dashed rules — the same shape as the briefing
    // card in the other column.
    <section aria-label="About this bill" className="divide-y divide-dashed rounded-lg border bg-card [&>*]:p-4">
      <div>
        {/* Animated so the card grows smoothly when a summary arrives. */}
        <AnimatedHeight>
          {/* Spotlight-tour target: the heading, AI chip and Summarize button. */}
          <div data-bill-tour="summary" className="mb-2 flex flex-wrap items-center gap-2">
            <SectionLabel id="bill-does-heading">What this bill does</SectionLabel>
            {aiSummary && latest && (
              <span
                className="inline-flex items-center gap-1 rounded-full bg-olive-soft/60 px-2 py-0.5 text-[11px] font-medium text-olive-dark"
                title={`Written by AI from the full text of ${latest.label}, not the short official description. It can make mistakes — the official text is the authority.`}
              >
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                AI Analysis
              </span>
            )}
            {canGenerate && latest?.originalText && (!aiSummary || canRefreshVersionSummary(aiSummary, latest.summaryPromptVersion)) && (
              <SummarizeLatest
                billId={billId}
                version={latest}
                refresh={aiSummary ? (summaryLooksTruncated(aiSummary) ? 'cut-off' : 'outdated') : null}
                onSummarized={(versionId, summary, headline) => {
                  setJustSummarized(versionId);
                  onSummarized?.(versionId, summary, headline);
                }}
              />
            )}
          </div>

          {display ? (
            <div key={aiSummary} className={cn('space-y-2', fadeIn)}>
              {display.paragraphs.map((segments, i) => (
                <p key={i} className="text-base leading-relaxed text-foreground/90 sm:text-[15px]">
                  <SummarySegments segments={segments} />
                </p>
              ))}
              {display.descriptionCheck && (
                <p className="flex items-start gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs leading-snug text-amber-900">
                  <Info className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    <span className="font-semibold">Official description check: </span>
                    {display.descriptionCheck}
                  </span>
                </p>
              )}
              {official && <OfficialDescription text={official} />}
            </div>
          ) : official ? (
            <ClampedText text={official} />
          ) : (
            <p className="text-sm text-muted-foreground">No description is available for this bill yet.</p>
          )}

          <AiSummaryCta hasSummary={!!aiSummary} className="mt-2" />
        </AnimatedHeight>
      </div>

      <ContestedSection versionLabel={latest?.label ?? null} />

      {display && display.affects.length > 0 && (
        <div className={cn(fadeIn || undefined)}>
          <SectionLabel id="bill-affects-heading">Who this affects</SectionLabel>
          <ul className="mt-2 space-y-1.5" aria-labelledby="bill-affects-heading">
            {display.affects.map((a) => (
              <li key={a.group} className="flex gap-2 text-sm leading-relaxed">
                <span className="mt-[0.6em] h-1 w-1 shrink-0 rounded-full bg-muted-foreground" aria-hidden="true" />
                <span>
                  <span className="font-semibold text-foreground">{a.group}: </span>
                  <span className="text-foreground/90">{a.effect}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {display && display.changes.length > 0 && (
        <div className={cn(fadeIn || undefined)}>
          <SectionLabel id="bill-changes-heading">What changed from current law</SectionLabel>
          <ul className="mt-2 space-y-1.5">
            {display.changes.map((segments, i) => (
              <li key={i} className="flex gap-2 text-sm leading-relaxed text-foreground/90">
                <span className="mt-[0.6em] h-1 w-1 shrink-0 rounded-full bg-muted-foreground" aria-hidden="true" />
                <span><SummarySegments segments={segments} /></span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {display && display.terms.length > 0 && (
        <div className={cn(fadeIn || undefined)}>
          <SectionLabel id="bill-terms-heading">Things to know</SectionLabel>
          <dl className="mt-2 space-y-1.5 text-sm leading-snug">
            {display.terms.map((t) => (
              <div key={t.term}>
                <dt className="inline font-semibold text-foreground">{t.term}: </dt>
                <dd className="inline text-muted-foreground">{t.definition}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {/* One notice for the whole column: every section above is AI-written. */}
      {display && (
        <p className="flex items-start gap-1 text-xs leading-snug text-muted-foreground">
          <Info className="mt-px h-3 w-3 shrink-0" aria-hidden="true" />
          <span>Everything above is AI-generated from the full text of {latest?.label ?? 'the latest version'}, and may be incomplete or wrong. Read the official text before relying on it or testifying.</span>
        </p>
      )}
    </section>
  );
}

/**
 * "What's contested and who said what". Testimony is not scraped or stored
 * yet, so the body says so; once it is, the AI fills this from the testimony
 * on the version named in the note (testimony is per draft).
 */
function ContestedSection({ versionLabel }: { versionLabel: string | null }) {
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 [&::-webkit-details-marker]:hidden">
        <ChevronRight
          className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-open:rotate-90 motion-reduce:transition-none"
          aria-hidden="true"
        />
        <SectionLabel>What&rsquo;s contested and who said what</SectionLabel>
      </summary>
      <div className="mt-2 space-y-1.5 pl-5">
        <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
          <MessageSquareQuote className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Testimony for this bill isn&rsquo;t available here yet.</span>
        </p>
        {versionLabel && (
          <p className="text-xs text-muted-foreground">
            Testimony is filed on each draft. This section will cover {versionLabel}, the latest version.
          </p>
        )}
      </div>
    </details>
  );
}

function ClampedText({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const long = text.length > CLAMP_THRESHOLD;
  return (
    <>
      <p className={cn('text-base leading-relaxed text-foreground sm:text-[15px]', long && !expanded && 'line-clamp-4 sm:line-clamp-none')}>
        {text}
      </p>
      {long && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="mt-1 text-sm font-medium text-primary hover:underline sm:hidden"
        >
          {expanded ? 'Show less' : 'Read more'}
        </button>
      )}
    </>
  );
}

function OfficialDescription({ text }: { text: string }) {
  return (
    <details className="group text-sm">
      <summary className="cursor-pointer text-xs font-medium text-primary hover:underline">
        Official description (the Legislature&rsquo;s short summary)
      </summary>
      <p className="mt-1 leading-relaxed text-foreground/80">{text}</p>
    </details>
  );
}

/** "Generate & view" users only — the server re-checks before any inference. */
function SummarizeLatest({
  billId,
  version,
  refresh,
  onSummarized,
}: {
  billId: string;
  version: BillVersion;
  /**
   * Regenerate a cached summary that was cut off or made with an older prompt
   * (the server re-checks); null for a first summary.
   */
  refresh: 'cut-off' | 'outdated' | null;
  onSummarized?: (versionId: string, summary: string, headline: string | null) => void;
}) {
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  async function summarize() {
    setLoading(true);
    try {
      const result = await data.summaries.summarizeDocument({ target: 'version', billId, id: version.id, refresh: refresh !== null });
      onSummarized?.(version.id, result.summary, result.headline ?? null);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: "Couldn't create the AI summary",
        description: error?.message || 'Something went wrong. Try again.',
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <SummarizeButton
      size="compact"
      className="ml-auto"
      onClick={summarize}
      loading={loading}
      stages={summaryStages('version', version.label)}
      label={
        refresh === 'cut-off'
          ? 'Finish Summary'
          : refresh === 'outdated'
            ? 'Update Summary'
            : `Summarize & Dive Deeper`
      }
      info={
        refresh === 'cut-off'
          ? 'This summary was cut off. Regenerating replaces it for everyone.'
          : refresh === 'outdated'
            ? 'This summary was made with an older format. Updating replaces it for everyone, and adds what changed from current law.'
            : `The current description comes straight from the capitol website. Our AI reads the current bill version, which is usually more specific than the official description. When you summarize with AI here, it updates the headline and description for everyone who views this bill.`
      }
    />
  );
}
