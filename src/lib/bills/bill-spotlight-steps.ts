import type { ReadingStep } from '@/lib/bills/bill-reading-steps';

/**
 * Elements of the bill details dialog the spotlight tour can point at. Each is
 * marked in the dialog with data-bill-tour="<target>".
 */
export type SpotlightTarget =
  | 'number'
  | 'title'
  | 'summary'
  | 'stage'
  | 'standing'
  | 'committees'
  | 'version'
  | 'introducers'
  | 'updates'
  | 'actions'
  // Versions & Reports tab
  | 'views'
  | 'versions-latest'
  | 'versions-timeline'
  | 'versions-report'
  | 'versions-compare-button'
  | 'versions-compare';

export interface SpotlightStep {
  id: string;
  target: SpotlightTarget;
  label: string;
  /** The bill's real value for this part, when it has one. */
  value: string | null;
  body: string;
}

/**
 * Spotlight tour steps in the order a newcomer should read the dialog. Content
 * for each part of the bill comes from the reading steps (so the explanations
 * stay the single source of truth); the stage, updates and actions steps have no
 * per-bill value to show and use fixed copy.
 */
export function buildSpotlightSteps(reading: readonly ReadingStep[]): SpotlightStep[] {
  const byId = new Map(reading.map((s) => [s.id, s]));
  const steps: SpotlightStep[] = [];

  const number = byId.get('number');
  if (number) {
    steps.push({ id: 'number', target: 'number', label: number.label, value: number.value, body: number.explanation });
  }

  const title = byId.get('title');
  if (title) {
    steps.push({ id: 'title', target: 'title', label: title.label, value: title.value, body: title.explanation });
  }

  const summary = byId.get('summary');
  if (summary) {
    steps.push({ id: 'summary', target: 'summary', label: summary.label, value: summary.value, body: summary.explanation });
  }

  const stage = byId.get('stage');
  steps.push(
    stage
      ? { id: 'stage', target: 'stage', label: stage.label, value: stage.value, body: stage.explanation }
      : {
          id: 'stage',
          target: 'stage',
          label: 'How far it got',
          value: null,
          body: 'This bar shows how far the bill has come through the legislative process, from Introduced to Law.',
        }
  );

  // The "where it stands" card shows the bill's status and, for a live bill,
  // its next deadline — so they share one step.
  const status = byId.get('status');
  const deadline = byId.get('deadline');
  if (status || deadline) {
    const parts = [status?.explanation, deadline && `Next deadline, ${deadline.value}: ${deadline.explanation}`];
    steps.push({
      id: 'standing',
      target: 'standing',
      label: status ? status.label : deadline!.label,
      value: status ? status.value : deadline!.value,
      body: parts.filter(Boolean).join(' '),
    });
  }

  const committees = byId.get('committees');
  if (committees) {
    steps.push({ id: 'committees', target: 'committees', label: committees.label, value: committees.value, body: committees.explanation });
  }

  const version = byId.get('version');
  if (version) {
    steps.push({ id: 'version', target: 'version', label: version.label, value: version.value, body: version.explanation });
  }

  const introducer = byId.get('introducer');
  if (introducer) {
    steps.push({ id: 'introducers', target: 'introducers', label: introducer.label, value: introducer.value, body: introducer.explanation });
  }

  steps.push({
    id: 'updates',
    target: 'updates',
    label: 'Status updates',
    value: null,
    body: 'The official history of the bill, newest first. Each entry is something that happened to it, and the letter shows the chamber: H for House, S for Senate.',
  });

  steps.push({
    id: 'actions',
    target: 'actions',
    label: 'Take action',
    value: null,
    body: 'Track the bill to follow it, write testimony before its hearing, or contact a legislator.',
  });

  return steps;
}

export interface VersionsTabFacts {
  versionCount: number;
  reportCount: number;
  /** e.g. "HSCR65"; the newest committee report's code, if any. */
  latestReportCode: string | null;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * Spotlight steps for the Versions & Reports tab, in the order the tab reads:
 * where you are, the latest draft and report, the timeline, a report, then
 * comparing drafts. The tour skips any whose element isn't on screen (no
 * reports yet; Compare is its own sub-tab on phones). The version label's
 * meaning comes from the reading steps, so it matches the Overview tour.
 */
export function buildVersionsSpotlightSteps(
  reading: readonly ReadingStep[],
  facts: VersionsTabFacts,
): SpotlightStep[] {
  const version = reading.find((s) => s.id === 'version');
  const steps: SpotlightStep[] = [];

  steps.push({
    id: 'views',
    target: 'views',
    label: 'Versions & Reports',
    value:
      facts.versionCount + facts.reportCount > 0
        ? `${plural(facts.versionCount, 'version')} · ${plural(facts.reportCount, 'committee report')}`
        : null,
    body:
      'This view shows every draft of the bill and the committee reports written about it. ' +
      'Switch back to Overview here at any time.',
  });

  steps.push({
    id: 'versions-latest',
    target: 'versions-latest',
    label: 'Latest version',
    value: version?.value ?? null,
    body:
      (version ? `${version.explanation} ` : '') +
      'This card shows where the bill stands now. Open the PDF for the official text, or use ' +
      'Summarize to have AI explain it in plain language. One summary is shared with everyone.',
  });

  steps.push({
    id: 'versions-timeline',
    target: 'versions-timeline',
    label: 'Timeline',
    value: null,
    body:
      'Every draft, newest first. When a committee amends the bill it becomes a new draft: HD1, HD2 ' +
      'in the House, SD1 in the Senate, CD1 in conference. Each committee report sits under the ' +
      'draft it produced.',
  });

  steps.push({
    id: 'versions-report',
    target: 'versions-report',
    label: 'Committee report',
    value: facts.latestReportCode,
    body:
      'A committee report records what a committee did with the bill: passed it, amended it, or held ' +
      'it, and who testified. It explains why the bill changed. Summarize it for the short version.',
  });

  steps.push({
    id: 'versions-compare-button',
    target: 'versions-compare-button',
    label: 'Compare with the previous draft',
    value: null,
    body: 'Compare shows exactly what this draft changed from the one before it.',
  });

  steps.push({
    id: 'versions-compare',
    target: 'versions-compare',
    label: 'Compare versions',
    value: null,
    body:
      'Pick any two drafts to see what changed between them, section by section, with added and ' +
      'removed text marked. Summarize these changes to get them in plain language.',
  });

  return steps;
}
