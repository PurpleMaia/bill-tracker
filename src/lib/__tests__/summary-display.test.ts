import { describe, it, expect } from 'vitest';
import { parseSummaryDisplay } from '@/lib/ai/summary-display';

describe('parseSummaryDisplay', () => {
  it('splits bold phrases into segments', () => {
    const r = parseSummaryDisplay('The working group would have **6 voting members**, and OHA gets **$55 million**.');
    expect(r.paragraphs).toEqual([
      [
        { text: 'The working group would have ', bold: false },
        { text: '6 voting members', bold: true },
        { text: ', and OHA gets ', bold: false },
        { text: '$55 million', bold: true },
        { text: '.', bold: false },
      ],
    ]);
    expect(r.terms).toEqual([]);
  });

  it('keeps blank-line paragraphs separate', () => {
    expect(parseSummaryDisplay('One.\n\nTwo.').paragraphs).toEqual([
      [{ text: 'One.', bold: false }],
      [{ text: 'Two.', bold: false }],
    ]);
  });

  it('pulls the Key terms list out of the body', () => {
    const text = [
      'OHA would receive **$55 million**.',
      '',
      'Key terms:',
      '- OHA (Office of Hawaiian Affairs): A state agency that serves Native Hawaiians.',
      '- **Public Land Trust**: Land the state holds in trust, partly for Native Hawaiians.',
    ].join('\n');
    const r = parseSummaryDisplay(text);
    expect(r.paragraphs).toHaveLength(1);
    expect(r.terms).toEqual([
      { term: 'OHA (Office of Hawaiian Affairs)', definition: 'A state agency that serves Native Hawaiians.' },
      { term: 'Public Land Trust', definition: 'Land the state holds in trust, partly for Native Hawaiians.' },
    ]);
  });

  it('pulls the Things to know list out, including current-law lines', () => {
    const r = parseSummaryDisplay(
      'Body.\n\nThings to know:\n- Current law (HRS §321-11): The department may inspect food establishments.\n- Sunset: The law expires on a set date.',
    );
    expect(r.paragraphs).toHaveLength(1);
    expect(r.terms).toEqual([
      { term: 'Current law (HRS §321-11)', definition: 'The department may inspect food establishments.' },
      { term: 'Sunset', definition: 'The law expires on a set date.' },
    ]);
  });

  it('accepts a bold "Key terms" heading and bullet styles', () => {
    const r = parseSummaryDisplay('Body.\n**Key terms:**\n* A: one.\n• B: two.');
    expect(r.terms.map((t) => t.term)).toEqual(['A', 'B']);
  });

  it('leaves an unmatched asterisk pair as plain text', () => {
    expect(parseSummaryDisplay('Costs **5 dollars.').paragraphs).toEqual([[{ text: 'Costs **5 dollars.', bold: false }]]);
  });

  it('handles summaries from older prompts with no markup', () => {
    expect(parseSummaryDisplay('Plain summary.')).toEqual({
      paragraphs: [[{ text: 'Plain summary.', bold: false }]],
      terms: [],
    });
  });
});

describe('summaryLooksTruncated', () => {
  it('is false for a summary that ends a sentence', async () => {
    const { summaryLooksTruncated } = await import('@/lib/ai/summary-display');
    expect(summaryLooksTruncated('Body.\n\nKey terms:\n- OHA (Office of Hawaiian Affairs): A state agency.')).toBe(false);
    expect(summaryLooksTruncated('Takes effect July 1 (§4)')).toBe(false);
    expect(summaryLooksTruncated('Body ends here.\n')).toBe(false);
  });

  it('is true when the last line stops mid-sentence', async () => {
    const { summaryLooksTruncated } = await import('@/lib/ai/summary-display');
    expect(summaryLooksTruncated('Body.\n\nKey terms:\n- OHA (Office of Hawaiian Affairs): A state agency that')).toBe(true);
    expect(summaryLooksTruncated('Body.\n\nKey terms:\n- Public Land')).toBe(true);
    expect(summaryLooksTruncated('The working group would')).toBe(true);
  });
});

describe('trimTruncatedSummary', () => {
  it('drops an unfinished last key term and keeps the rest', async () => {
    const { trimTruncatedSummary } = await import('@/lib/ai/summary-display');
    const cut = 'Body.\n\nKey terms:\n- A: Done.\n- B: Not fini';
    expect(trimTruncatedSummary(cut)).toBe('Body.\n\nKey terms:\n- A: Done.');
  });

  it('drops a dangling Key terms heading when no term survived', async () => {
    const { trimTruncatedSummary } = await import('@/lib/ai/summary-display');
    expect(trimTruncatedSummary('Body.\n\nKey terms:\n- B: Not fini')).toBe('Body.');
    expect(trimTruncatedSummary('Body.\n\nKey te')).toBe('Body.');
  });

  it('handles the Things to know heading the same way', async () => {
    const { trimTruncatedSummary } = await import('@/lib/ai/summary-display');
    expect(trimTruncatedSummary('Body.\n\nThings to know:\n- A: Done.\n- B: Not fini')).toBe('Body.\n\nThings to know:\n- A: Done.');
    expect(trimTruncatedSummary('Body.\n\nThings to')).toBe('Body.');
  });

  it('returns null when the summary body itself was cut off', async () => {
    const { trimTruncatedSummary } = await import('@/lib/ai/summary-display');
    expect(trimTruncatedSummary('The working group would')).toBeNull();
    expect(trimTruncatedSummary('First paragraph.\n\nSecond paragraph stops')).toBeNull();
  });

  it('leaves a complete summary unchanged', async () => {
    const { trimTruncatedSummary } = await import('@/lib/ai/summary-display');
    expect(trimTruncatedSummary('Body.\n\nKey terms:\n- A: Done.')).toBe('Body.\n\nKey terms:\n- A: Done.');
  });
});

describe('canRefreshVersionSummary', () => {
  it('allows refreshing only an outdated or cut-off summary', async () => {
    const { canRefreshVersionSummary } = await import('@/lib/ai/summary-display');
    const { SUMMARY_PROMPT_VERSION } = await import('@/lib/ai/prompt-versions');
    expect(canRefreshVersionSummary('Complete.', SUMMARY_PROMPT_VERSION)).toBe(false);
    expect(canRefreshVersionSummary('Complete.', 'v2')).toBe(true);
    expect(canRefreshVersionSummary('Body.\n\nKey terms:\n- OHA: A state ag', SUMMARY_PROMPT_VERSION)).toBe(true);
    expect(canRefreshVersionSummary(null, 'v1')).toBe(false);
  });
});
