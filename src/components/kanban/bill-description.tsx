'use client';

import { useState } from 'react';
import { Info, Sparkles } from 'lucide-react';
import { AiSummaryCta } from '@/components/llm/ai-summary-cta';
import { RichSummary } from '@/components/llm/rich-summary';
import { AnimatedHeight } from '@/components/ui/animated-height';
import { canRefreshVersionSummary, summaryLooksTruncated } from '@/lib/ai/summary-display';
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

interface BillDescriptionProps {
  billId: string;
  /** The Legislature's description — shown in full when there is no AI summary. */
  description: string | null | undefined;
  /** The bill's versions; the LATEST one's shared AI summary leads when present. */
  versions: BillVersion[];
  /** Called after this viewer generates the latest version's summary. */
  onSummarized?: (versionId: string, summary: string, headline: string | null) => void;
}

/**
 * "What this bill does" — the plain-language hook that leads the bill briefing
 * card, so someone deciding whether to track a bill first learns what it is
 * about.
 *
 * Shows the AI summary of the bill's LATEST version when anyone has generated
 * one (summaries are shared with everyone who hasn't turned AI off), with the
 * official description one click away. Otherwise shows the full official
 * description. An older version's summary is never shown here: after an
 * amendment it would describe a bill that no longer exists.
 *
 * Clamped to four lines on phones (with Read more) so the rest of the overview
 * stays in view; full text from sm: up.
 */
export function BillDescription({ billId, description, versions, onSummarized }: BillDescriptionProps) {
  const { canView, canGenerate } = useAiPreference();
  const latest = pickLatestVersion(versions);
  const aiSummary = canView ? latest?.aiSummary ?? null : null;
  const official = description?.trim() || null;
  // The version this viewer just summarized: only that summary animates in,
  // so a cached one doesn't replay the reveal every time the bill is opened.
  const [justSummarized, setJustSummarized] = useState<string | null>(null);

  if (!aiSummary && !official) return null;

  return (
    <section aria-labelledby="bill-description-heading">
      {/* Animated so the briefing card grows smoothly when a summary arrives. */}
      <AnimatedHeight>
        {/* Spotlight-tour target: the heading, AI chip and Summarize button. */}
        <div data-bill-tour="summary" className="mb-2 flex flex-wrap items-center gap-2">
          <h3
            id="bill-description-heading"
            className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
          >
            What this bill does
          </h3>
          {aiSummary && latest && (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-olive-soft/60 px-2 py-0.5 text-[11px] font-medium text-olive-dark"
              title={`Written by AI from the full text of ${latest.label}, not the short official description. It can make mistakes — the official text is the authority.`}
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              AI summary · {latest.label}
            </span>
          )}
          {/* The section's action sits in its header row, right-aligned: the
              usual place for a section-level action, and it costs no height. */}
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

        {aiSummary ? (
          <>
            <RichSummary
              key={aiSummary}
              text={aiSummary}
              animate={!!latest && latest.id === justSummarized}
              className="text-base leading-relaxed text-foreground/90 sm:text-[15px]"
            />
            <p className="mt-2 flex items-start gap-1 text-xs leading-snug text-muted-foreground">
              <Info className="mt-px h-3 w-3 shrink-0" aria-hidden="true" />
              <span>AI-generated from the full text of {latest?.label ?? 'the latest version'}, and may be incomplete or wrong. Read the official text before relying on it or testifying.</span>
            </p>
            {official && <OfficialDescription text={official} />}
          </>
        ) : (
          official && <ClampedText text={official} />
        )}

        <AiSummaryCta hasSummary={!!aiSummary} className="mt-2" />
      </AnimatedHeight>
    </section>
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
    <details className="group mt-2 text-sm">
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
            ? 'This summary was made with an older format. Updating replaces it for everyone.'
            : `The current description comes straight from the capitol website. Our AI reads the current bill version, which is usually more specific than the official description. When you summarize with AI here, it updates the headline and description for everyone who views this bill.`
      }
    />
  );
}
