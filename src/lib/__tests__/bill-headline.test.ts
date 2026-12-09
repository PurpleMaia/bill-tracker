import { describe, it, expect } from 'vitest';
import {
  splitDescription,
  formatTopicLabel,
  pickLatestVersion,
  getCardHeadline,
  parseVersionSummaryOutput,
  HEADLINE_MAX_CHARS,
} from '@/lib/bills/bill-headline';

describe('splitDescription', () => {
  it('leads with the first sentence and keeps the rest', () => {
    expect(splitDescription('Establishes a farm to school grant program. Appropriates funds.')).toEqual({
      headline: 'Establishes a farm to school grant program.',
      rest: 'Appropriates funds.',
    });
  });

  it('returns the whole text as the headline when there is one sentence', () => {
    expect(splitDescription('Appropriates funds for school meals.')).toEqual({
      headline: 'Appropriates funds for school meals.',
      rest: null,
    });
  });

  it('does not split on common abbreviations or initials', () => {
    const d = 'Conforms state law to U.S. Department of Agriculture rules under Haw. Rev. Stat. No. 5 and H.B. 12. Takes effect 7/1/2050.';
    expect(splitDescription(d).headline).toBe(
      'Conforms state law to U.S. Department of Agriculture rules under Haw. Rev. Stat. No. 5 and H.B. 12.',
    );
    expect(splitDescription(d).rest).toBe('Takes effect 7/1/2050.');
  });

  it('does not split inside a dollar amount', () => {
    expect(splitDescription('Appropriates $1.5 million for food hubs. Sunsets in 2030.').headline)
      .toBe('Appropriates $1.5 million for food hubs.');
  });

  it('drops the trailing draft marker like "(HD1)" from the headline', () => {
    expect(splitDescription('Prohibits polystyrene food containers. (HD1)')).toEqual({
      headline: 'Prohibits polystyrene food containers.',
      rest: null,
    });
    expect(splitDescription('Establishes a pilot. Appropriates funds. (SD2)').rest).toBe('Appropriates funds.');
  });

  it('returns nulls for empty or whitespace descriptions', () => {
    expect(splitDescription('')).toEqual({ headline: null, rest: null });
    expect(splitDescription('   ')).toEqual({ headline: null, rest: null });
    expect(splitDescription(null)).toEqual({ headline: null, rest: null });
  });
});

describe('formatTopicLabel', () => {
  it('strips RELATING TO and title-cases', () => {
    expect(formatTopicLabel('RELATING TO FARM-TO-SCHOOL PROCUREMENT.')).toBe('Farm-To-School Procurement');
  });

  it('handles titles without the prefix and empty input', () => {
    expect(formatTopicLabel('MAKING APPROPRIATIONS.')).toBe('Making Appropriations');
    expect(formatTopicLabel('RELATING TO ')).toBeNull();
    expect(formatTopicLabel(null)).toBeNull();
  });
});

describe('pickLatestVersion', () => {
  it('picks the latest full draft in legislative order, not insertion order', () => {
    const v = [{ label: 'HB1_SD1' }, { label: 'HB1' }, { label: 'HB1_HD2' }, { label: 'HB1_HD1' }];
    expect(pickLatestVersion(v)?.label).toBe('HB1_SD1');
  });

  it('skips proposed drafts and floor amendments, which are not the whole bill', () => {
    const v = [{ label: 'HB1' }, { label: 'HB1_CD1' }, { label: 'HB1_CD1_HFA4' }, { label: 'HB1_CD1_PROPOSED' }];
    expect(pickLatestVersion(v)?.label).toBe('HB1_CD1');
  });

  it('falls back to the latest of any kind when only partial drafts exist', () => {
    expect(pickLatestVersion([{ label: 'HB1_HD1_PROPOSED' }])?.label).toBe('HB1_HD1_PROPOSED');
  });

  it('returns null for no versions', () => {
    expect(pickLatestVersion([])).toBeNull();
    expect(pickLatestVersion(undefined)).toBeNull();
  });
});

describe('getCardHeadline', () => {
  const bill = {
    nickname: null,
    ai_headline: null,
    description: 'Establishes a farm to school grant program. Appropriates funds.',
    bill_title: 'RELATING TO AGRICULTURE.',
  };

  it('prefers the personal nickname', () => {
    expect(getCardHeadline({ ...bill, nickname: ' Farm grants ', ai_headline: 'X' })).toEqual({ text: 'Farm grants', source: 'nickname' });
  });

  it('uses the AI headline of the latest version next', () => {
    expect(getCardHeadline({ ...bill, ai_headline: 'Schools could buy more local food' }))
      .toEqual({ text: 'Schools could buy more local food', source: 'ai' });
  });

  it('falls back to the cleaned RELATING TO title when there is no AI headline', () => {
    expect(getCardHeadline(bill)).toEqual({ text: 'Agriculture', source: 'title' });
  });

  it('falls back to the first sentence of the description when there is no title', () => {
    expect(getCardHeadline({ ...bill, bill_title: '' }))
      .toEqual({ text: 'Establishes a farm to school grant program.', source: 'description' });
  });

  it('returns null text when nothing is usable', () => {
    expect(getCardHeadline({ description: '', bill_title: '' })).toEqual({ text: null, source: 'description' });
  });
});

describe('parseVersionSummaryOutput', () => {
  it('splits the Headline line from the summary', () => {
    expect(parseVersionSummaryOutput('Headline: Farmers could sell raw milk directly\n\nFarmers would be allowed to sell.'))
      .toEqual({ headline: 'Farmers could sell raw milk directly', summary: 'Farmers would be allowed to sell.' });
  });

  it('tolerates markdown bold, quotes and extra whitespace around the headline', () => {
    expect(parseVersionSummaryOutput('  **Headline:** "Schools must test water"  \nSchools would have to test.'))
      .toEqual({ headline: 'Schools must test water', summary: 'Schools would have to test.' });
  });

  it('removes bold markers inside the headline (cards show plain text)', () => {
    expect(parseVersionSummaryOutput('Headline: **Public Land Trust** restructured, OHA to receive **$55 million**\n\nBody.').headline)
      .toBe('Public Land Trust restructured, OHA to receive $55 million');
  });

  it('keeps bold and the Key terms block in the summary', () => {
    const raw = 'Headline: X changes\n\nOHA gets **$55 million**.\n\nKey terms:\n- OHA (Office of Hawaiian Affairs): A state agency.';
    expect(parseVersionSummaryOutput(raw).summary)
      .toBe('OHA gets **$55 million**.\n\nKey terms:\n- OHA (Office of Hawaiian Affairs): A state agency.');
  });

  it('keeps the whole text as the summary when there is no headline line', () => {
    expect(parseVersionSummaryOutput('Farmers would be allowed to sell.'))
      .toEqual({ headline: null, summary: 'Farmers would be allowed to sell.' });
  });

  it('drops a headline that ignores the length limit', () => {
    const long = 'x'.repeat(HEADLINE_MAX_CHARS + 1);
    expect(parseVersionSummaryOutput(`Headline: ${long}\nBody.`)).toEqual({ headline: null, summary: 'Body.' });
  });

  it('returns an empty summary when only a headline came back', () => {
    expect(parseVersionSummaryOutput('Headline: Something')).toEqual({ headline: 'Something', summary: '' });
  });
});
