import { describe, it, expect } from 'vitest';
import {
  buildDocumentTimeline,
  changesSentence,
  draftName,
  reportBody,
  toParagraphs,
} from '@/lib/versions/document-timeline';
import type { BillVersion, CommitteeReport } from '@/types/legislation';

const doc = { htmlLink: null, pdfLink: null, originalText: null, aiSummary: null, createdAt: null, summaryGeneratedAt: null };
const v = (label: string): BillVersion => ({ id: label, label, ...doc });
const r = (label: string): CommitteeReport => ({ id: label, label, reportCode: label.split('_').pop()!, ...doc });
const NAMES = { AGR: 'Agriculture', EDU: 'Education' };

describe('draftName', () => {
  it.each([
    ['HB1427_', 'As introduced'],
    ['HB1427_HD1_', 'House Draft 1'],
    ['SB2118_SD2', 'Senate Draft 2'],
    ['HB1334_CD1', 'Conference Draft 1'],
    ['SB894_SD1_PROPOSED', 'Senate Draft 1, proposed'],
    ['HB1334_CD1_HFA4', 'House Floor Amendment 4'],
  ])('%s → %s', (label, name) => expect(draftName(label)).toBe(name));
});

describe('buildDocumentTimeline', () => {
  it('puts the report that made a draft below it, and one that kept it above', () => {
    const { entries, other } = buildDocumentTimeline(
      [v('SB2118_HD1_'), v('SB2118_'), v('SB2118_SD1_')],
      [r('SB2118_SD1_SSCR890'), r('SB2118_HD1_HSCR1204'), r('SB2118_SD1_SSCR412')],
      [],
      NAMES,
    );
    expect(entries.map((e) => (e.kind === 'draft' ? e.name : `${e.code} ${e.madeDraft}`))).toEqual([
      'House Draft 1',
      'HSCR 1204 true',
      'SSCR 890 false',
      'Senate Draft 1',
      'SSCR 412 true',
      'As introduced',
    ]);
    expect(other).toEqual([]);
    const newest = entries[0];
    expect(newest.kind === 'draft' && [newest.current, newest.previousId, newest.madeById]).toEqual([true, 'SB2118_SD1_', 'SB2118_HD1_HSCR1204']);
  });

  it('takes the committee and date from the history line that names the report', () => {
    const { entries } = buildDocumentTimeline(
      [v('HB1427'), v('HB1427_HD1')],
      [r('HB1427_HD1_HSCR112')],
      [
        { statustext: 'Reported from EDU (Stand. Com. Rep. No. 112).', date: '2/1/2027', chamber: 'S' },
        { statustext: 'Reported from AGR (Stand. Com. Rep. No. 112) as amended in HD 1.', date: '2/4/2027', chamber: 'H' },
        { statustext: 'Reported from AGR (Stand. Com. Rep. No. 1123).', date: '3/4/2027', chamber: 'H' },
      ],
      NAMES,
    );
    const report = entries[1];
    expect(report).toMatchObject({ name: 'House Agriculture report', released: '2/4/2027', outcome: 'Passed with changes, which made House Draft 1.' });
  });

  it('uses the report number when no history line matches', () => {
    const { entries } = buildDocumentTimeline([v('HB1427')], [r('HB1427_HSCR10')], [], NAMES);
    expect(entries[0]).toMatchObject({ name: 'HSCR 10', released: null, outcome: 'Passed without changes. The bill moved on as introduced.' });
  });

  it('keeps reports with no draft apart', () => {
    const { entries, other } = buildDocumentTimeline([v('HB1427')], [r('HB1427_HD2_HSCR9')], [], NAMES);
    expect(entries).toHaveLength(1);
    expect(other).toHaveLength(1);
  });

  it('tolerates a bill whose documents have not loaded', () => {
    expect(buildDocumentTimeline(undefined, undefined, undefined, NAMES)).toEqual({ entries: [], other: [] });
  });
});

describe('changesSentence', () => {
  it('counts the sections that changed', () => {
    expect(changesSentence({ added: 1, removed: 1, modified: 1, unchanged: 2 })).toBe('Three sections changed: one edited, one removed, one new.');
    expect(changesSentence({ added: 0, removed: 0, modified: 1, unchanged: 2 })).toBe('One section changed: it was edited.');
    expect(changesSentence({ added: 0, removed: 0, modified: 12, unchanged: 0 })).toBe('12 sections changed: 12 edited.');
    expect(changesSentence({ added: 0, removed: 0, modified: 0, unchanged: 4 })).toBe('The wording did not change between these drafts.');
  });
});

describe('report and bill text', () => {
  it('starts a report at its purpose', () => {
    expect(reportBody('Your Committee begs leave to report as follows:\n\nThe purpose and intent of this measure is to feed people.')).toBe(
      'The purpose and intent of this measure is to feed people.',
    );
    expect(reportBody('  ')).toBeNull();
    expect(reportBody('Plain text')).toBe('Plain text');
  });
  it('joins hard-wrapped lines and splits on blank ones', () => {
    expect(toParagraphs('one\n  two\n\n\nthree')).toEqual(['one two', 'three']);
  });
});
