import { describe, it, expect } from 'vitest';
import {
  normalizeCompanionNumber,
  parseCompanionRefs,
  isPair,
  pickLiveCompanion,
  hasLiveCompanion,
  companionHeadline,
  reverseLookupProbe,
  suffixedNumberPattern,
  syncCompanionStatus,
  type CompanionCandidate,
} from '../bills/companions';
import { statusRank } from '../bills/derived-status';
import type { BillCompanion } from '@/types/legislation';

function cand(over: Partial<CompanionCandidate>): CompanionCandidate {
  return {
    id: 'x',
    bill_number: 'HB1',
    year: 2025,
    dead: false,
    archived: false,
    bill_status: 'introduced',
    companions: null,
    ...over,
  };
}

const deadHB = cand({ id: 'hb', bill_number: 'HB123', dead: true, companions: [{ bill_number: 'SB456', year: 2025 }] });

describe('normalizeCompanionNumber', () => {
  it('uppercases and strips spaces and draft suffixes', () => {
    expect(normalizeCompanionNumber('sb 456 SD1')).toBe('SB456');
    expect(normalizeCompanionNumber('HB48 HD2 SD1 CD1')).toBe('HB48');
  });
  it('returns empty string for null', () => {
    expect(normalizeCompanionNumber(null)).toBe('');
  });
});

describe('parseCompanionRefs', () => {
  it('drops non-arrays and malformed entries', () => {
    expect(parseCompanionRefs(null)).toEqual([]);
    expect(parseCompanionRefs('x')).toEqual([]);
    expect(parseCompanionRefs([{ foo: 1 }])).toEqual([]);
  });
  it('keeps valid refs', () => {
    expect(parseCompanionRefs([{ bill_number: 'SB456', year: 2025 }])).toEqual([{ bill_number: 'SB456', year: 2025 }]);
  });
});

describe('isPair', () => {
  const sb = cand({ id: 'sb', bill_number: 'SB456' });
  it('pairs when only A lists B', () => {
    expect(isPair(deadHB, sb)).toBe(true);
  });
  it('pairs when only B lists A', () => {
    const a = cand({ id: 'hb', bill_number: 'HB123', dead: true });
    const b = cand({ id: 'sb', bill_number: 'SB456', companions: [{ bill_number: 'HB123', year: 2025 }] });
    expect(isPair(a, b)).toBe(true);
  });
  it('does not pair across years', () => {
    expect(isPair(deadHB, cand({ id: 'sb', bill_number: 'SB456', year: 2026 }))).toBe(false);
  });
  it('ignores a bill listing itself', () => {
    const self = cand({ id: 'hb', bill_number: 'HB123', companions: [{ bill_number: 'HB123', year: 2025 }] });
    expect(isPair(self, self)).toBe(false);
  });
  it('matches across number formatting drift', () => {
    const a = cand({ id: 'hb', bill_number: 'HB123', dead: true, companions: [{ bill_number: 'sb 456', year: 2025 }] });
    expect(isPair(a, cand({ id: 'sb', bill_number: 'SB456' }))).toBe(true);
  });
});

describe('pickLiveCompanion', () => {
  it('returns null when every candidate is dead', () => {
    expect(pickLiveCompanion(deadHB, [cand({ id: 'sb', bill_number: 'SB456', dead: true })])).toBeNull();
  });
  it('prefers non-archived over archived', () => {
    const archived = cand({ id: 'a', bill_number: 'SB456', archived: true, bill_status: 'conferencePassed' });
    const hb = cand({ id: 'hb', bill_number: 'HB123', dead: true, companions: [{ bill_number: 'SB456', year: 2025 }, { bill_number: 'SB789', year: 2025 }] });
    const live = cand({ id: 'b', bill_number: 'SB789', bill_status: 'introduced' });
    expect(pickLiveCompanion(hb, [archived, live])?.id).toBe('b');
  });
  it('picks the furthest-along live companion', () => {
    const hb = cand({ id: 'hb', bill_number: 'HB123', dead: true, companions: [{ bill_number: 'SB456', year: 2025 }, { bill_number: 'SB789', year: 2025 }] });
    const early = cand({ id: 'e', bill_number: 'SB456', bill_status: 'introduced' });
    const late = cand({ id: 'l', bill_number: 'SB789', bill_status: 'conferencePassed' });
    expect(pickLiveCompanion(hb, [early, late])?.id).toBe('l');
  });
  it('returns an archived enacted companion when it is the only live one', () => {
    const law = cand({ id: 'law', bill_number: 'SB456', archived: true, bill_status: 'governorSigns' });
    expect(pickLiveCompanion(deadHB, [law])?.id).toBe('law');
  });
  it('ignores candidates that are not a pair', () => {
    expect(pickLiveCompanion(deadHB, [cand({ id: 'z', bill_number: 'SB999' })])).toBeNull();
  });
  it('does not throw on malformed companions', () => {
    const bad = cand({ id: 'hb', bill_number: 'HB123', dead: true, companions: { nope: true } });
    expect(pickLiveCompanion(bad, [cand({ id: 'sb', bill_number: 'SB456' })])).toBeNull();
  });
});

describe('statusRank', () => {
  it('ranks later statuses higher and unknown as 0', () => {
    expect(statusRank('conferencePassed')).toBeGreaterThan(statusRank('introduced'));
    expect(statusRank(null)).toBe(0);
  });
});

describe('companionHeadline', () => {
  const base: BillCompanion = { id: 'sb', bill_number: 'SB456', year: 2025, status: 'scheduled2', enacted: false };
  it('reads "Moving as" for a live companion', () => {
    expect(companionHeadline(base)).toBe('Moving as SB 456');
  });
  it('reads "Became law as" for an enacted companion', () => {
    expect(companionHeadline({ ...base, status: 'governorSigns', enacted: true })).toBe('Became law as SB 456');
  });
});

describe('hasLiveCompanion', () => {
  const c: BillCompanion = { id: 'sb', bill_number: 'SB456', year: 2025, status: 'introduced', enacted: false };
  it('is true only for a dead bill with a companion', () => {
    expect(hasLiveCompanion({ dead: true, companion: c })).toBe(true);
    expect(hasLiveCompanion({ dead: false, companion: c })).toBe(false);
    expect(hasLiveCompanion({ dead: true, companion: null })).toBe(false);
  });
});

describe('reverseLookupProbe', () => {
  it('probes by normalized number only, leaving the year to isPair', () => {
    expect(reverseLookupProbe('hb 123')).toBe('[{"bill_number":"HB123"}]');
  });
  it('returns null when there is no number', () => {
    expect(reverseLookupProbe(null)).toBeNull();
  });
});

describe('suffixedNumberPattern', () => {
  it('matches draft-suffixed variants with a space boundary', () => {
    expect(suffixedNumberPattern('SB1432')).toBe('SB1432 %');
  });
  it('escapes LIKE metacharacters', () => {
    expect(suffixedNumberPattern('SB_1%')).toBe('SB\\_1\\% %');
  });
});

describe('syncCompanionStatus', () => {
  const companion: BillCompanion = { id: 'sb', bill_number: 'SB456', year: 2025, status: 'scheduled1', enacted: false };
  const dead = { id: 'hb', dead: true, companion };
  it('uses the companion card status when the companion is on the board', () => {
    const out = syncCompanionStatus(dead, new Map([['sb', 'crossoverWaiting1']]));
    expect(out.companion?.status).toBe('crossoverWaiting1');
  });
  it('returns the same object when nothing changed or the companion is off the board', () => {
    expect(syncCompanionStatus(dead, new Map([['sb', 'scheduled1']]))).toBe(dead);
    expect(syncCompanionStatus(dead, new Map())).toBe(dead);
  });
});
