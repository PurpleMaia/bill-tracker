import { describe, it, expect } from 'vitest';
import { contactedByNames, formatNames, teamTestimonyChip } from '@/lib/bills/team-activity';

describe('formatNames', () => {
  it('joins names naturally', () => {
    expect(formatNames([])).toBe('');
    expect(formatNames(['Kai'])).toBe('Kai');
    expect(formatNames(['Kai', 'Lena'])).toBe('Kai and Lena');
    expect(formatNames(['Kai', 'Lena', 'Noe'])).toBe('Kai, Lena and Noe');
  });

  it('summarizes long lists and drops duplicates', () => {
    expect(formatNames(['Kai', 'Lena', 'Noe', 'Ana'])).toBe('Kai, Lena and 2 others');
    expect(formatNames(['Kai', 'Kai', 'Lena'])).toBe('Kai and Lena');
  });
});

describe('teamTestimonyChip', () => {
  it('is null without teammate testimony', () => {
    expect(teamTestimonyChip(undefined)).toBeNull();
    expect(teamTestimonyChip({ billId: 'b', submittedBy: [], draftingBy: [] })).toBeNull();
  });

  it('says who testified once a teammate submitted, naming who is still drafting', () => {
    expect(teamTestimonyChip({ billId: 'b', submittedBy: ['Kai'], draftingBy: ['Lena'] })).toEqual({
      kind: 'submitted',
      label: 'Kai testified for your team',
      tooltip: 'Submitted by Kai. Lena is still drafting.',
    });
  });

  it('shows Team drafting while teammates are only writing', () => {
    expect(teamTestimonyChip({ billId: 'b', submittedBy: [], draftingBy: ['Kai', 'Lena'] })).toEqual({
      kind: 'drafting',
      label: 'Team drafting',
      tooltip: 'Kai and Lena are writing testimony for this bill.',
    });
  });
});

describe('contactedByNames', () => {
  it('lists the user first as "you", then teammates', () => {
    expect(
      contactedByNames([
        { mine: false, contactedBy: 'Kai' },
        { mine: true, contactedBy: 'Me Myself' },
        { mine: false, contactedBy: 'Kai' },
      ]),
    ).toBe('you and Kai');
  });

  it('lists only teammates when the user logged none', () => {
    expect(contactedByNames([{ mine: false, contactedBy: 'Lena' }])).toBe('Lena');
  });
});
