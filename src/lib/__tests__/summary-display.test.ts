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
      affects: [],
      changes: [],
      descriptionCheck: null,
      terms: [],
    });
  });

  it('splits a sectioned (v6) summary into its parts', () => {
    const text = [
      '**What this bill does:**',
      'The authority would be renamed and get **$350 million**.',
      '',
      'What changed from current law:',
      '- Previously the **stadium authority**; now the Halawa redevelopment authority.',
      '- Previously repairs and operations;',
      '  now demolition only.',
      '',
      'Description check: The official description also says it takes effect in 3000, but the text does not.',
      '',
      'Things to know:',
      '- Lapse: Unspent money returns to the fund it came from.',
    ].join('\n');
    const r = parseSummaryDisplay(text);
    expect(r.paragraphs).toHaveLength(1);
    expect(r.paragraphs[0][1]).toEqual({ text: '$350 million', bold: true });
    expect(r.changes).toHaveLength(2);
    expect(r.changes[0][1]).toEqual({ text: 'stadium authority', bold: true });
    expect(r.changes[1].map((s) => s.text).join('')).toBe('Previously repairs and operations; now demolition only.');
    expect(r.descriptionCheck).toMatch(/^The official description also says/);
    expect(r.terms).toEqual([{ term: 'Lapse', definition: 'Unspent money returns to the fund it came from.' }]);
  });

  it('parses Who this affects, keeping only lines that cite a bill section', () => {
    const text = [
      'What this bill does:',
      'Body.',
      '',
      'Who this affects:',
      '- **Restaurants**: Must post calorie counts on menus (§2).',
      '- Department of Health: May fine a restaurant up to $500 (§§3-4).',
      '- Consumers: Will likely eat healthier.',
      '- Farmers markets',
    ].join('\n');
    expect(parseSummaryDisplay(text).affects).toEqual([
      { group: 'Restaurants', effect: 'Must post calorie counts on menus (§2).' },
      { group: 'Department of Health', effect: 'May fine a restaurant up to $500 (§§3-4).' },
    ]);
  });

  it('treats a "None" description check as absent', () => {
    expect(parseSummaryDisplay('Body.\n\nDescription check: None.').descriptionCheck).toBeNull();
  });

  it('does not mistake an ordinary sentence with a colon for a heading', () => {
    const r = parseSummaryDisplay('Takes effect: July 1, 2026.');
    expect(r.paragraphs).toHaveLength(1);
    expect(r.changes).toEqual([]);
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

  it('drops an unfinished change bullet or description check in a v6 summary', async () => {
    const { trimTruncatedSummary } = await import('@/lib/ai/summary-display');
    expect(trimTruncatedSummary('What this bill does:\nBody.\n\nWhat changed from current law:\n- Previously A; now B.\n- Previously C; no'))
      .toBe('What this bill does:\nBody.\n\nWhat changed from current law:\n- Previously A; now B.');
    expect(trimTruncatedSummary('What this bill does:\nBody.\n\nWhat changed from current law:\n- Previously C; no'))
      .toBe('What this bill does:\nBody.');
    expect(trimTruncatedSummary('What this bill does:\nBody.\n\nDescription check: The official description also'))
      .toBe('What this bill does:\nBody.');
    expect(trimTruncatedSummary('What this bill does:\nBody.\n\nWhat changed fr')).toBe('What this bill does:\nBody.');
  });

  it('drops an unfinished Who this affects line', async () => {
    const { trimTruncatedSummary } = await import('@/lib/ai/summary-display');
    expect(trimTruncatedSummary('What this bill does:\nBody.\n\nWho this affects:\n- A: Must file (§2).\n- B: May no'))
      .toBe('What this bill does:\nBody.\n\nWho this affects:\n- A: Must file (§2).');
  });

  it('returns null when only a heading survives', async () => {
    const { trimTruncatedSummary } = await import('@/lib/ai/summary-display');
    expect(trimTruncatedSummary('What this bill does:\nThe authority would')).toBeNull();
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
