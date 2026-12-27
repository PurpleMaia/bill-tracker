import { describe, it, expect } from 'vitest';
import { letterheadCommittee, testimonyCommittee, timeLeftLabel, writerHearing } from '../testimony/writer-hearing';

const NOTICE = 'Bill scheduled to be heard by EDN on Friday, 02-12-27 9:00AM in House conference room 325.';
const at = (iso: string) => new Date(iso);
const base = {
  billStatus: 'scheduled2',
  latestStatusText: NOTICE,
  currentRound: { chamber: 'house' as const, committee: 'EDN' },
  testimonyRound: null,
  closedReason: null,
  now: at('2027-02-10T19:00:00Z'),
};

describe('testimonyCommittee', () => {
  it('names only the committee hearing the bill', () => {
    expect(testimonyCommittee(base)).toBe('EDN');
  });
  it('trusts the hearing notice over an inferred step, for the current round', () => {
    expect(testimonyCommittee({ ...base, currentRound: { chamber: 'house', committee: 'AGR' } })).toBe('EDN');
  });
  it('keeps an earlier testimony on the committee it was written for', () => {
    expect(testimonyCommittee({ ...base, testimonyRound: { chamber: 'house', committee: 'AGR' } })).toBe('AGR');
  });
  it('ignores a past notice while waiting on the next committee', () => {
    expect(testimonyCommittee({ ...base, billStatus: 'waiting2', currentRound: { chamber: 'house', committee: 'FIN' } })).toBe('FIN');
  });
  it('has none in conference', () => {
    expect(testimonyCommittee({ ...base, billStatus: 'conferenceScheduled', currentRound: { chamber: 'conference', committee: null } })).toBeNull();
  });
});

describe('letterheadCommittee', () => {
  it('spells out the name with its code', () => {
    expect(letterheadCommittee('EDN', { EDN: 'House Education' })).toBe('House Education (EDN)');
  });
  it('falls back to the code', () => {
    expect(letterheadCommittee('AGL/WTL', {})).toBe('AGL/WTL');
    expect(letterheadCommittee(null, {})).toBeNull();
  });
});

describe('writerHearing', () => {
  it('gives the hearing and a deadline 24 hours before it', () => {
    const h = writerHearing(base);
    expect(h).toMatchObject({ kind: 'scheduled', committee: 'EDN', late: false, urgent: true });
    if (h.kind === 'scheduled') expect(h.dueAt.toISOString()).toBe('2027-02-11T19:00:00.000Z');
  });
  it('is late inside the last 24 hours', () => {
    expect(writerHearing({ ...base, now: at('2027-02-11T20:00:00Z') })).toMatchObject({ kind: 'scheduled', late: true });
  });
  it('says so when no time is posted', () => {
    expect(writerHearing({ ...base, latestStatusText: 'Hearing scheduled.' })).toMatchObject({ kind: 'timeUnknown', committee: 'EDN' });
  });
  it('waits while no hearing is set', () => {
    expect(writerHearing({ ...base, billStatus: 'waiting2' })).toEqual({ kind: 'waiting', committee: 'EDN' });
  });
  it('marks testimony for an earlier round', () => {
    expect(writerHearing({ ...base, testimonyRound: { chamber: 'house', committee: 'AGR' } })).toEqual({ kind: 'earlier', nowAt: 'House · EDN' });
  });
  it('passes on why testimony is closed', () => {
    expect(writerHearing({ ...base, closedReason: 'This bill failed' })).toEqual({ kind: 'closed', reason: 'This bill failed' });
  });
});

describe('timeLeftLabel', () => {
  const now = at('2027-02-10T19:00:00Z');
  it('rounds down', () => {
    expect(timeLeftLabel(at('2027-02-15T18:00:00Z'), now)).toBe('4 days left');
    expect(timeLeftLabel(at('2027-02-11T18:59:00Z'), now)).toBe('23 hours left');
    expect(timeLeftLabel(at('2027-02-10T20:30:00Z'), now)).toBe('1 hour left');
    expect(timeLeftLabel(at('2027-02-10T19:00:20Z'), now)).toBe('1 minute left');
  });
});
