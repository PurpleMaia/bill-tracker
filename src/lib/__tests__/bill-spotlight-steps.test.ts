import { describe, it, expect } from 'vitest';
import { buildReadingSteps, type ReadingInput } from '../bills/bill-reading-steps';
import { buildSpotlightSteps, buildVersionsSpotlightSteps } from '../bills/bill-spotlight-steps';

const input: ReadingInput = {
  billNumber: 'HB100',
  billTitle: 'RELATING TO FARMS',
  introducer: 'SAYAMA',
  committeeAssignment: 'AGR, FIN',
  latestVersionLabel: 'HB100_HD1',
  currentStatus: 'scheduled1',
  deadlineName: 'First Decking',
  dead: false,
  committeeNames: { AGR: 'Agriculture', FIN: 'Finance' },
};

const build = (over: Partial<ReadingInput> = {}) =>
  buildSpotlightSteps(buildReadingSteps({ ...input, ...over }));

describe('buildSpotlightSteps', () => {
  it('walks the dialog in reading order, ending with the actions', () => {
    const ids = build().map((s) => s.id);
    expect(ids[0]).toBe('number');
    expect(ids[ids.length - 1]).toBe('actions');
    expect(ids).toEqual([
      'number', 'title', 'stage', 'standing', 'committees', 'version', 'introducers', 'updates', 'actions',
    ]);
  });

  it('explains "What this bill does" and its Summarize button right after the title', () => {
    const ids = build({ aiSummaryVersionLabel: null }).map((s) => s.id);
    expect(ids.slice(0, 3)).toEqual(['number', 'title', 'summary']);

    const step = build({ aiSummaryVersionLabel: null }).find((s) => s.id === 'summary')!;
    expect(step.target).toBe('summary');
    expect(step.value).toBe('Official description');
    expect(step.body).toContain('Summarize button');
    expect(step.body).toContain('full text');
  });

  it('names the summarized version when an AI summary is showing', () => {
    const step = build({ aiSummaryVersionLabel: 'HB100_HD1' }).find((s) => s.id === 'summary')!;
    expect(step.value).toBe('AI summary of HB100_HD1');
  });

  it('carries the bill’s real values through', () => {
    const steps = build();
    expect(steps.find((s) => s.id === 'number')?.value).toBe('HB100');
    expect(steps.find((s) => s.id === 'committees')?.value).toBe('AGR, FIN');
    expect(steps.find((s) => s.id === 'version')?.value).toBe('HB100_HD1');
  });

  it('folds the next deadline into the standing step', () => {
    const standing = build().find((s) => s.id === 'standing')!;
    expect(standing.body).toContain('Next deadline, First Decking');
  });

  it('uses fixed copy for the progress bar when a bill has no stage', () => {
    const stage = build({ dead: true }).find((s) => s.id === 'stage')!;
    expect(stage.value).toBeNull();
    expect(stage.body.length).toBeGreaterThan(0);
  });

  it('omits parts the bill lacks but always keeps number, updates and actions', () => {
    const ids = build({ billTitle: null, introducer: null, committeeAssignment: null, latestVersionLabel: null })
      .map((s) => s.id);
    expect(ids).toContain('number');
    expect(ids).toContain('updates');
    expect(ids).toContain('actions');
    expect(ids).not.toContain('title');
    expect(ids).not.toContain('committees');
    expect(ids).not.toContain('introducers');
  });

  it('gives every step a target, label and body', () => {
    for (const s of build()) {
      expect(s.target).toBeTruthy();
      expect(s.label.length).toBeGreaterThan(0);
      expect(s.body.length).toBeGreaterThan(0);
    }
  });
});

describe('buildVersionsSpotlightSteps', () => {
  const reading = buildReadingSteps(input);
  const facts = { versionCount: 3, reportCount: 2, latestReportCode: 'HSCR65' };

  it('walks the Versions & Reports tab in reading order', () => {
    expect(buildVersionsSpotlightSteps(reading, facts).map((s) => s.target)).toEqual([
      'views',
      'versions-latest',
      'versions-timeline',
      'versions-report',
      'versions-compare-button',
      'versions-compare',
    ]);
  });

  it('shows the bill’s real counts, latest version and report', () => {
    const steps = buildVersionsSpotlightSteps(reading, facts);
    expect(steps.find((s) => s.id === 'views')?.value).toBe('3 versions · 2 committee reports');
    expect(steps.find((s) => s.id === 'versions-latest')?.value).toBe('HB100_HD1');
    expect(steps.find((s) => s.id === 'versions-report')?.value).toBe('HSCR65');
  });

  it('explains the Summarize buttons', () => {
    const steps = buildVersionsSpotlightSteps(reading, facts);
    expect(steps.find((s) => s.id === 'versions-latest')?.body).toContain('Summarize');
    expect(steps.find((s) => s.id === 'versions-compare')?.body).toContain('Summarize these changes');
  });

  it('handles a bill with nothing filed yet', () => {
    const steps = buildVersionsSpotlightSteps(
      buildReadingSteps({ ...input, latestVersionLabel: null }),
      { versionCount: 0, reportCount: 0, latestReportCode: null },
    );
    expect(steps[0].value).toBeNull();
    expect(steps.find((s) => s.id === 'versions-latest')?.value).toBeNull();
    expect(steps[0].body).toContain('Switch back to Overview');
  });

  it('uses singular words for one of each', () => {
    const steps = buildVersionsSpotlightSteps(reading, { versionCount: 1, reportCount: 1, latestReportCode: null });
    expect(steps[0].value).toBe('1 version · 1 committee report');
  });
});
