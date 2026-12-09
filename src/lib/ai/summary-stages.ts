/**
 * The progress labels a summarize button steps through while it waits. Pure.
 *
 * A summary is ONE model call, so there is no real progress to report; these
 * advance on a timer, in the order the prompt has the model work (read the
 * text, pick out the terms and changes, write). They tell the user the wait is
 * normal, without claiming a step has finished. The last stage holds until the
 * answer arrives.
 */

export type SummaryKind = 'version' | 'report' | 'diff';

export interface SummaryStage {
  label: string;
  /** When this stage's label appears, in ms after the click. */
  startsAtMs: number;
}

/** When stage 2 and stage 3 appear. Typical summaries take 10–30s. */
const STAGE_STARTS_MS = [0, 5_000, 12_000] as const;

export function summaryStages(kind: SummaryKind, documentLabel?: string | null): SummaryStage[] {
  const labels: [string, string, string] =
    kind === 'version'
      ? [
          documentLabel ? `Reading the full text of ${documentLabel}…` : 'Reading the full bill text…',
          'Finding key terms and changes…',
          'Writing the plain-language summary…',
        ]
      : kind === 'report'
        ? ['Reading the committee report…', 'Finding what the committee did…', 'Writing the summary…']
        : ['Comparing the two drafts…', 'Finding what changed…', 'Writing the summary…'];
  return labels.map((label, i) => ({ label, startsAtMs: STAGE_STARTS_MS[i] }));
}

/** Index of the stage showing `elapsedMs` after the click (the last one holds). */
export function stageIndexAt(stages: SummaryStage[], elapsedMs: number): number {
  let index = 0;
  for (let i = 0; i < stages.length; i++) {
    if (elapsedMs >= stages[i].startsAtMs) index = i;
  }
  return index;
}
