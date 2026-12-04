import { describe, it, expect } from 'vitest';
import {
  finalStatusFromLines,
  hasVetoAndAct,
  parseReferralLine,
  latestReferral,
} from '../bills/status-lines';

const lines = (...texts: string[]) => texts.map((statustext) => ({ statustext }));

describe('finalStatusFromLines', () => {
  it('maps an Act line to governorSigns', () => {
    expect(finalStatusFromLines(lines('Transmitted to Governor.', 'Act 012, on 04/22/2025 (Gov. Msg. No. 1112).')))
      .toBe('governorSigns');
  });

  it('maps law without signature even though the line names an Act', () => {
    expect(finalStatusFromLines(lines("Became law without the Governor's signature, Act 260, on 07/09/2025.")))
      .toBe('lawWithoutSignature');
  });

  it('lets a later enactment beat an earlier intent-to-veto line, in any order', () => {
    const ls = lines('Notice of intent to veto (Gov. Msg. No. 1300).', 'Act 300, on 07/09/2025 (Gov. Msg. No. 1400).');
    expect(finalStatusFromLines(ls)).toBe('governorSigns');
    expect(finalStatusFromLines([...ls].reverse())).toBe('governorSigns');
  });

  it('maps veto lines to vetoList', () => {
    expect(finalStatusFromLines(lines('Transmitted to Governor.', 'Vetoed on 07/09/2025 (Gov. Msg. No. 1501).')))
      .toBe('vetoList');
  });

  it('maps transmitted/enrolled lines to transmittedGovernor', () => {
    expect(finalStatusFromLines(lines('Enrolled to Governor.'))).toBe('transmittedGovernor');
  });

  it('ignores a mention of an older Act that is not the bill becoming one', () => {
    expect(finalStatusFromLines(lines('Report adopted; amends Act 310, SLH 2024.'))).toBeNull();
  });

  it('returns null with no governor-stage line', () => {
    expect(finalStatusFromLines(lines('Referred to AGR, FIN, referral sheet 1'))).toBeNull();
  });

  it('flags bills with both veto and Act lines', () => {
    expect(hasVetoAndAct(lines('Vetoed on 07/09/2025.', 'Act 001, on 07/10/2025.'))).toBe(true);
    expect(hasVetoAndAct(lines('Act 001, on 07/10/2025.'))).toBe(false);
  });
});

describe('parseReferralLine', () => {
  it('parses a referral with a referral sheet', () => {
    expect(parseReferralLine('Referred to AGR, CPC, FIN, referral sheet 1'))
      .toEqual({ assignment: 'AGR, CPC, FIN', reReferral: false });
  });

  it('parses a re-referral with joint committees and a trailing period', () => {
    expect(parseReferralLine('Re-referred to HLT/CPN, WAM.'))
      .toEqual({ assignment: 'HLT/CPN, WAM', reReferral: true });
  });

  it('ignores a passage line that refers the bill on to its next committee', () => {
    expect(parseReferralLine('Passed Second Reading and referred to the committee(s) on FIN')).toBeNull();
  });

  it('ignores a referral line it cannot fully parse', () => {
    expect(parseReferralLine('Referred to the Committee on Finance')).toBeNull();
  });
});

describe('latestReferral', () => {
  it('takes the latest referral line by date, not by row order', () => {
    expect(latestReferral([
      { statustext: 'Re-referred to CPC, FIN, referral sheet 9', date: '2/10/2025' },
      { statustext: 'Referred to AGR, CPC, FIN, referral sheet 1', date: '1/24/2025' },
    ])).toEqual({ kind: 'found', assignment: 'CPC, FIN', date: '2/10/2025' });
  });

  it('prefers a re-referral over a referral on the same day', () => {
    expect(latestReferral([
      { statustext: 'Re-referred to CPC, FIN', date: '1/24/2025' },
      { statustext: 'Referred to AGR, CPC, FIN', date: '1/24/2025' },
    ])).toEqual({ kind: 'found', assignment: 'CPC, FIN', date: '1/24/2025' });
  });

  it('reports ambiguity when same-day referrals disagree', () => {
    const r = latestReferral([
      { statustext: 'Referred to AGR, FIN', date: '3/14/2025' },
      { statustext: 'Referred to JDC, FIN', date: '3/14/2025' },
    ]);
    expect(r.kind).toBe('ambiguous');
  });

  it('returns none without referral lines', () => {
    expect(latestReferral([{ statustext: 'Introduced and Pass First Reading.', date: '1/17/2025' }]))
      .toEqual({ kind: 'none' });
  });
});
