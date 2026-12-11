'use server';

// Action arm for AI summaries. THE consent boundary: opt-in is read from the DB
// here, server-side, before any inference. The client-side check in
// report-summary.tsx is a UI courtesy, NOT enforcement (spec §3).
//
// A cache hit is not an inference — it returns without calling the model.

import { requireSession } from '@/lib/auth/auth-guards';
import { getUserPreferences } from '@/db/queries/user-preferences';
import {
  getSummarySource,
  saveSummary,
  getBillCommittees,
  getCachedDiffSummary,
  saveDiffSummary,
  type SummaryTarget,
} from '@/db/queries/summaries';
import { getVersionHtmlLinks } from '@/db/queries/bills-read';
import { parseVersionLabelFromReport } from '@/lib/versions/bill-versions';
import {
  summarizeDocumentWithLLM,
  summarizeReportWithLLM,
  summarizeDiffWithLLM,
  getSummaryModelName,
} from '@/services/llm';
import { compareVersionHtml } from '@/services/bill-diff';
import { fetchMarkedBillText } from '@/services/bill-html';
import { ApiError } from '@/lib/core/errors';
import { AiServiceError, clipForLog } from '@/lib/ai/ai-errors';
import { canGenerateAiSummaries } from '@/lib/ai/ai-preference';
import { parseVersionSummaryOutput } from '@/lib/bills/bill-headline';
import { canRefreshVersionSummary, trimTruncatedSummary } from '@/lib/ai/summary-display';
import type { SummaryResult } from '@/types/legislation';

const AI_NOT_GENERATE = new ApiError(
  'AI_NOT_OPTED_IN',
  403,
  'Creating AI summaries is off for your account. Choose "Generate & view" in Settings.',
);

/**
 * Only users on "Generate & view" may trigger inference. Reads consent from the
 * DB; never trust a client-supplied flag. ("View only" users read summaries
 * others generated through the bill read paths, never through these actions.)
 */
async function requireAiGenerate(): Promise<void> {
  const { user } = await requireSession.fromAction();
  const prefs = await getUserPreferences(user.id);
  if (!canGenerateAiSummaries(prefs.ai_preference)) throw AI_NOT_GENERATE;
}

export async function summarizeDocumentAction(input: {
  target: SummaryTarget;
  billId: string;
  id: string;
  /**
   * Regenerate a bill-version summary made with an older prompt. Ignored for a
   * current summary or a report, so it can never re-bill the same output.
   */
  refresh?: boolean;
}): Promise<SummaryResult> {
  await requireAiGenerate();

  // billId scopes the lookup: the document id is client-supplied, and without
  // this a logged-in opted-in caller could summarize (and persist a summary
  // against) any version or report in the corpus by guessing ids. A document
  // that does not belong to this bill is indistinguishable from one that does
  // not exist, which is the correct response either way.
  const source = await getSummarySource(input.target, input.billId, input.id);
  if (!source) throw new ApiError('NOT_FOUND', 404, 'Document not found.');

  const model = await getSummaryModelName();

  // Cache hit: no inference, no tokens, no write. The one exception is an
  // explicit refresh of a version summary from an older prompt.
  const refreshing =
    input.refresh === true &&
    input.target === 'version' &&
    canRefreshVersionSummary(source.aiSummary, source.promptVersion);
  if (source.aiSummary && !refreshing) {
    return { summary: source.aiSummary, model, headline: source.aiHeadline };
  }

  // A bill version is read from its HTML when possible: only the HTML keeps the
  // underlines that mark wording the bill ADDS to existing law. Reports have no
  // such marks and stay on the stored text. Any HTML failure falls back.
  const markedText =
    input.target === 'version' ? await fetchMarkedBillText(source.htmlLink) : null;
  const text = markedText ?? source.originalText;
  if (!text || text.trim().length === 0) {
    throw new ApiError('NO_TEXT', 422, 'This document has no stored text to summarize.');
  }

  // Bill versions and committee reports get DIFFERENT prompts. A version is the
  // proposed law; a report is a record of what a committee did to it (passed,
  // amended, deferred, who testified). Summarizing a report with the bill prompt
  // produced a description of the measure and buried the actions.
  const rateLimitKey = `llm:summary:${input.target}:${input.id}`;
  let headline: string | null = null;
  let summary: string;
  // What the model wrote, kept for the server log if it proves unusable.
  let rawOutput: string | null = null;
  if (input.target === 'report') {
    const raw = await summarizeReportWithLLM({
      label: source.label,
      reportCode: source.reportCode,
      // A report label embeds the version it belongs to, e.g.
      // HB139_HD1_HSCR65 -> HB139_HD1.
      versionLabel: parseVersionLabelFromReport(source.label),
      text,
      rateLimitKey,
    });
    summary = raw.trim();
    if (!summary) rawOutput = raw;
  } else {
    const out = await summarizeDocumentWithLLM({
      label: source.label,
      kind: 'bill version',
      committees: source.committees,
      officialDescription: source.officialDescription,
      text,
      textIsMarked: markedText !== null,
      rateLimitKey,
    });
    // A version's output starts with a "Headline:" line (prompt v2+).
    rawOutput = out.text;
    const parsed = parseVersionSummaryOutput(out.text);
    headline = parsed.headline;
    if (!headline) {
      // Not fatal (the card falls back to the title), but worth seeing why.
      console.warn('[LLM] version summary had no usable headline line', {
        label: source.label,
        output: clipForLog(out.text, 600),
      });
    }
    // Never cache a cut-off answer as if it were complete: drop an unfinished
    // trailing key term, and refuse a summary whose body was cut off.
    summary = trimTruncatedSummary(parsed.summary) ?? '';
    if (out.truncated && !summary) {
      console.error('[LLM] version summary was cut off mid-body', {
        label: source.label,
        output: clipForLog(out.text),
      });
      throw new ApiError(
        'SUMMARY_FAILED',
        502,
        'The summary was cut off before it finished. Try again.',
      );
    }
  }

  // The model answered, but with nothing usable (e.g. only a "Headline:" line).
  // Model-server failures never reach here: the LLM service throws a specific
  // AiServiceError (unreachable, timed out, rate limited, ...) instead.
  if (!summary) {
    console.error('[LLM] answer contained no summary', {
      target: input.target,
      label: source.label,
      output: clipForLog(rawOutput),
    });
    throw new ApiError('SUMMARY_FAILED', 502, "The AI's answer didn't contain a summary. Try again.");
  }

  await saveSummary(input.target, input.billId, input.id, summary, headline);
  return { summary, model, headline };
}

export async function summarizeDiffAction(input: {
  billId: string;
  olderId: string;
  newerId: string;
}): Promise<SummaryResult> {
  await requireAiGenerate();

  // Scoped lookup first: it proves both versions belong to this bill before the
  // shared cache is read or written.
  const { older, newer } = await getVersionHtmlLinks(input.billId, input.olderId, input.newerId);
  if (!older || !newer) throw new ApiError('NOT_FOUND', 404, 'Version not found.');

  // Shared cache (version_diff_summaries): someone already paid for this pair.
  const cached = await getCachedDiffSummary(input.billId, input.olderId, input.newerId);
  if (cached) return { summary: cached, model: await getSummaryModelName() };

  const committees = await getBillCommittees(input.billId);

  const comparison = await compareVersionHtml({
    olderLabel: older.label,
    newerLabel: newer.label,
    olderUrl: older.htmlLink,
    newerUrl: newer.htmlLink,
  });

  // No diff, no summary (spec §Error handling). An ungrounded account of a
  // legislative amendment is worse than none.
  //
  // "Nothing to summarize" covers two cases: the comparison failed outright, and
  // the comparison succeeded but found no CHANGED section. The second is why we
  // count changed sections rather than all sections — a parse can return a full
  // set of sections all tagged 'unchanged' (comparing a version against itself
  // does exactly this), and paying for an inference to be told "nothing changed"
  // is waste when the diff already knows it for free.
  const changedSections = comparison.sections.filter((s) => s.kind !== 'unchanged');
  if (comparison.error || changedSections.length === 0) {
    throw new ApiError('NO_DIFF', 422, 'These versions could not be compared, so there is nothing to summarize.');
  }

  let summary: string;
  try {
    summary = await summarizeDiffWithLLM({
      comparison,
      committees,
      rateLimitKey: `llm:diff:${input.olderId}:${input.newerId}`,
    });
  } catch (error) {
    // A large comparison is the usual cause of a timeout here. Suggest a
    // smaller comparison rather than a retry that would time out the same way.
    if (error instanceof AiServiceError && error.reason === 'timeout' && changedSections.length > 12) {
      throw new AiServiceError(
        'timeout',
        error.upstreamStatus,
        `The AI server timed out on ${changedSections.length} changed sections — that comparison is too large. Try two adjacent drafts instead.`,
      );
    }
    throw error;
  }

  await saveDiffSummary(input.billId, input.olderId, input.newerId, summary);
  return { summary, model: await getSummaryModelName() };
}
