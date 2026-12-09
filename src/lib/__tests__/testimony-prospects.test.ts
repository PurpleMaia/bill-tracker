import { describe, it, expect } from 'vitest';
import { buildTestimonyProspects, type ProspectBill } from '@/lib/testimony/testimony-prospects';
import { getDraftEligibility, getTestimonyEligibility } from '@/lib/testimony/testimony-eligibility';
import { deadlinesForYear } from '@/lib/testimony/session-deadlines';

// Early in the 2026 session: every deadline is still ahead.
const NOW = new Date('2026-01-26T20:00:00Z');

function bill(overrides: Partial<ProspectBill> & { id: string }): ProspectBill {
  return {
    bill_number: overrides.id.toUpperCase(),
    year: 2026,
    current_bill_status: 'introduced',
    committee_assignment: 'AGR',
    dead: false,
    archived: false,
    latest_update: { statustext: 'Referred to AGR.' },
    ...overrides,
  };
}

describe('buildTestimonyProspects', () => {
  it('lists open bills with or without a hearing, flagging which are scheduled', () => {
    const result = buildTestimonyProspects(
      [
        bill({ id: 'hb1' }),
        bill({
          id: 'hb2',
          current_bill_status: 'scheduled1',
          latest_update: { statustext: 'The committee(s) on AGR has scheduled a public hearing on 02-20-26 9:00AM.' },
        }),
      ],
      [],
      NOW,
    );
    expect(result.map((p) => [p.billId, p.scheduled])).toEqual([
      ['hb1', false],
      ['hb2', true],
    ]);
  });

  it('drops archived, failed, closed and duplicate bills', () => {
    const result = buildTestimonyProspects(
      [
        bill({ id: 'a', archived: true }),
        bill({ id: 'b', dead: true }),
        bill({ id: 'c', current_bill_status: 'conferenceAssigned' }),
        bill({ id: 'd', current_bill_status: 'governorSigns' }),
        bill({ id: 'e' }),
        bill({ id: 'e' }),
      ],
      [],
      NOW,
    );
    expect(result.map((p) => p.billId)).toEqual(['e']);
  });

  it('drops bills with a testimony for the current round, keeps ones written for an earlier round', () => {
    const result = buildTestimonyProspects(
      [bill({ id: 'a' }), bill({ id: 'b' })],
      [
        { billId: 'a', isCurrentRound: true, chamber: 'house', committee: 'AGR' },
        { billId: 'b', isCurrentRound: false, chamber: 'house', committee: 'EDN' },
      ],
      NOW,
    );
    expect(result.map((p) => p.billId)).toEqual(['b']);
  });

  it('keeps a bill waiting on its next committee, before that hearing is scheduled', () => {
    const result = buildTestimonyProspects(
      [
        bill({
          id: 'sb5',
          current_bill_status: 'waiting2',
          committee_assignment: 'AEN, WAM',
          latest_update: { statustext: 'The committee(s) on AEN recommend(s) that the measure be PASSED, UNAMENDED.' },
        }),
      ],
      [],
      NOW,
    );
    expect(result.map((p) => [p.billId, p.scheduled])).toEqual([['sb5', false]]);
  });
});

describe('buildTestimonyProspects with pre-round testimonies', () => {
  it('a pre-round testimony alone covers the bill', () => {
    const result = buildTestimonyProspects(
      [bill({ id: 'a' })],
      [{ billId: 'a', isCurrentRound: true, chamber: null, committee: null }],
      NOW,
    );
    expect(result).toEqual([]);
  });

  it('once a round-tagged testimony exists, a pre-round one no longer covers a later hearing', () => {
    const result = buildTestimonyProspects(
      [bill({ id: 'a' })],
      [
        { billId: 'a', isCurrentRound: true, chamber: null, committee: null },
        { billId: 'a', isCurrentRound: false, chamber: 'house', committee: 'EDN' },
      ],
      NOW,
    );
    expect(result.map((p) => p.billId)).toEqual(['a']);
  });
});

describe('getDraftEligibility', () => {
  const base = {
    dead: false,
    committeeAssignment: 'AEN, WAM',
    deadlines: deadlinesForYear(2026),
    today: '2026-01-26',
    latestStatusText: 'The committee(s) on AEN recommend(s) that the measure be PASSED, UNAMENDED.',
  };

  it('allows drafting for the next committee while public testimony is not open yet', () => {
    const input = { ...base, billStatus: 'waiting2' as const };
    expect(getTestimonyEligibility(input).allowed).toBe(false);
    expect(getDraftEligibility(input).allowed).toBe(true);
  });

  it('stays closed after a scheduled hearing was held, and for enacted / failed / conference bills', () => {
    expect(getDraftEligibility({ ...base, billStatus: 'scheduled1', hearingPassed: true }).allowed).toBe(false);
    expect(getDraftEligibility({ ...base, billStatus: 'governorSigns' }).allowed).toBe(false);
    expect(getDraftEligibility({ ...base, billStatus: 'waiting2', dead: true }).allowed).toBe(false);
    expect(getDraftEligibility({ ...base, billStatus: 'conferenceAssigned' }).allowed).toBe(false);
  });

  it('stays closed past the final hearing deadline', () => {
    expect(getDraftEligibility({ ...base, billStatus: 'waiting2', today: '2026-12-31' }).allowed).toBe(false);
  });

  it('does not close a future-session bill with an earlier session final deadline', () => {
    const late = { ...base, billStatus: 'introduced' as const, latestStatusText: null, today: '2026-12-31' };
    expect(getDraftEligibility(late).allowed).toBe(false);
    expect(getDraftEligibility({ ...late, billYear: 2027 }).allowed).toBe(true);
    expect(getDraftEligibility({ ...late, billYear: 2026 }).allowed).toBe(false);
  });
});
