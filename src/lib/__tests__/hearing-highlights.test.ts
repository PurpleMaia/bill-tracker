import { describe, it, expect } from 'vitest';
import { buildHearingHighlights, closesInLabel, parseHearingCommittee } from '@/lib/testimony/hearing-highlights';
import type { ProspectBill } from '@/lib/testimony/testimony-prospects';

// 2026-02-10 08:00 HST; hearings are written in HST as the scraper does.
const NOW = new Date('2026-02-10T18:00:00Z');
const NOTICE = (committee: string, when: string) =>
  `The committee(s) on ${committee} has scheduled a public hearing on ${when} in conference room 308.`;

function bill(overrides: Partial<ProspectBill> & { id: string }): ProspectBill {
  return {
    bill_number: overrides.id.toUpperCase(),
    year: 2026,
    current_bill_status: 'scheduled1',
    committee_assignment: 'FIN',
    dead: false,
    archived: false,
    latest_update: { statustext: NOTICE('FIN', '02-12-26 9:00AM') },
    ...overrides,
  };
}

describe('parseHearingCommittee', () => {
  it('reads both notice formats and joint referrals', () => {
    expect(parseHearingCommittee(NOTICE('FIN', '02-12-26 9:00AM'))).toBe('FIN');
    expect(parseHearingCommittee(NOTICE('AGR/EDN', '02-12-26 9:00AM'))).toBe('AGR/EDN');
    expect(parseHearingCommittee(NOTICE('SIM-JHA', '02-12-26 9:00AM'))).toBe('SIM-JHA');
    expect(parseHearingCommittee('Bill scheduled to be heard by HSG on Friday, 01-31-25 9:15AM in House conference room 329.')).toBe('HSG');
    expect(parseHearingCommittee('Referred to AGR, FIN.')).toBeNull();
    expect(parseHearingCommittee(null)).toBeNull();
  });
});

describe('closesInLabel', () => {
  const hearing = new Date('2026-02-12T19:00:00Z'); // Thu 9:00 AM HST
  it('counts down to 24 hours before the hearing', () => {
    expect(closesInLabel(hearing, NOW)).toBe('Closes in 1d 1h');
    expect(closesInLabel(hearing, new Date('2026-02-11T15:40:00Z'))).toBe('Closes in 3h 20m');
    expect(closesInLabel(hearing, new Date('2026-02-11T18:59:00Z'))).toBe('Closes in 1m');
  });
  it('is "Due now" inside the last 24 hours', () => {
    expect(closesInLabel(hearing, new Date('2026-02-12T10:00:00Z'))).toBe('Due now');
  });
});

describe('buildHearingHighlights', () => {
  it('lists upcoming hearings soonest first, with the committee and the user’s testimony', () => {
    const result = buildHearingHighlights(
      [
        bill({ id: 'later', latest_update: { statustext: NOTICE('WAM', '02-20-26 1:30PM') } }),
        bill({ id: 'soon' }),
      ],
      [{ id: 't1', billId: 'later', isCurrentRound: true, submittedAt: null, chamber: 'house', committee: 'WAM' }],
      NOW,
    );
    expect(result.map((h) => [h.billId, h.committee, h.testimony])).toEqual([
      ['soon', 'FIN', null],
      ['later', 'WAM', { id: 't1', submitted: false }],
    ]);
  });

  it('ignores an earlier round’s testimony, and a pre-round one once rounds exist', () => {
    const [h] = buildHearingHighlights(
      [bill({ id: 'a' })],
      [
        { id: 'old', billId: 'a', isCurrentRound: false, submittedAt: '2026-01-20T00:00:00Z', chamber: 'house', committee: 'AGR' },
        { id: 'legacy', billId: 'a', isCurrentRound: true, submittedAt: null, chamber: null, committee: null },
      ],
      NOW,
    );
    expect(h.testimony).toBeNull();
  });

  it('leaves out passed hearings, unparseable notices, unscheduled, archived and failed bills', () => {
    const result = buildHearingHighlights(
      [
        bill({ id: 'past', latest_update: { statustext: NOTICE('FIN', '02-09-26 9:00AM') } }),
        bill({ id: 'no-time', latest_update: { statustext: 'Hearing notice posted.' } }),
        bill({ id: 'waiting', current_bill_status: 'waiting2' }),
        bill({ id: 'archived', archived: true }),
        bill({ id: 'dead', dead: true }),
      ],
      [],
      NOW,
    );
    expect(result).toEqual([]);
  });
});
