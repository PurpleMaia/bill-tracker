import { describe, it, expect } from 'vitest';
import {
  billStatusPhrase,
  billTone,
  billWhenLine,
  billWhereLine,
  companionNote,
} from '@/lib/bills/bill-status-line';
import type { BillCompanion } from '@/types/legislation';

const NOW = new Date('2027-02-10T19:00:00Z');
const NAMES = { AGR: 'Agriculture', EDN: 'House Education', FIN: 'Finance', EDU: 'Education', WAM: 'Ways and Means' };
const HEARING = 'Bill scheduled to be heard by AGR on Friday, 02-12-27 9:00AM in House conference room 325 VIA VIDEOCONFERENCE.';
const live: BillCompanion = { id: 'c', bill_number: 'HB1427', year: 2027, status: 'scheduled1', enacted: false, dead: false };
const bill = (over = {}) => ({ bill_number: 'HB1427', status: 'scheduled1', dead: false, companion: null, committee_assignment: 'AGR, EDN, FIN', ...over });

describe('billTone', () => {
  it('marks a stopped bill with a live companion as moving, not failed', () => {
    expect(billTone(bill({ dead: true }))).toBe('failed');
    expect(billTone(bill({ dead: true, companion: live }))).toBe('moving');
    expect(billTone(bill({ dead: true, companion: { ...live, dead: true } }))).toBe('failed');
  });
  it('keeps a law green even when the row is flagged dead', () => {
    expect(billTone(bill({ status: 'governorSigns', dead: true }))).toBe('law');
  });
  it('gives every bill in the Vetoed column the vetoed colour, never the failed red', () => {
    expect(billTone(bill({ status: 'vetoList' }))).toBe('vetoed');
    expect(billTone(bill({ status: 'vetoList', dead: true }))).toBe('vetoed');
    expect(billTone(bill({ status: 'vetoList', dead: true, companion: live }))).toBe('moving');
  });
});

describe('billStatusPhrase', () => {
  it('names the hearing day in Hawaii time, before and after it', () => {
    expect(billStatusPhrase(bill(), HEARING, NOW)).toBe('Hearing Fri, Feb 12');
    expect(billStatusPhrase(bill(), HEARING, new Date('2027-02-13T00:00:00Z'))).toBe('Heard Fri, Feb 12');
  });
  it('falls back to the step when the notice has no date', () => {
    expect(billStatusPhrase(bill(), 'Hearing scheduled.', NOW)).toBe('1st hearing set');
  });
  it('ignores an old hearing once the bill is waiting again', () => {
    expect(billStatusPhrase(bill({ status: 'waiting2' }), HEARING, NOW)).toBe('Waiting for 2nd hearing');
  });
  it('says where a stopped bill went', () => {
    expect(billStatusPhrase(bill({ dead: true }), HEARING, NOW)).toBe('Failed in committee');
    expect(billStatusPhrase(bill({ dead: true, status: 'conferencePassed' }), '', NOW)).toBe('Failed final reading');
    expect(billStatusPhrase(bill({ dead: true, companion: live }), '', NOW)).toBe('Moving as HB 1427');
  });
  it('tells an intent to veto from a veto', () => {
    expect(billStatusPhrase(bill({ status: 'vetoList' }), 'Notice of intent to veto (Gov. Msg. No. 1).', NOW)).toBe('May be vetoed');
    expect(billStatusPhrase(bill({ status: 'vetoList' }), 'Vetoed (Gov. Msg. No. 1369).', NOW)).toBe('Vetoed');
  });
  it('stays short enough for the card', () => {
    for (const status of ['introduced', 'crossoverWaiting3', 'conferenceAssigned', 'transmittedGovernor', 'deferred1', null]) {
      expect(billStatusPhrase(bill({ status }), null, NOW).length).toBeLessThanOrEqual(23);
    }
  });
});

describe('companionNote', () => {
  it('is only written for a stopped bill whose companion goes on', () => {
    expect(companionNote(bill({ companion: live }))).toBeNull();
    expect(companionNote(bill({ dead: true, companion: live }))).toBe('This bill stopped, but its companion HB 1427 is still moving.');
  });
});

describe('billWhenLine', () => {
  it('says when and where the hearing is', () => {
    expect(billWhenLine(bill(), [{ statustext: HEARING, date: '2/9/2027' }], NAMES, NOW)).toEqual({
      lead: 'Hearing Friday, Feb 12 at 9:00 AM',
      rest: ', House Agriculture, room 325',
    });
  });
  it('names the committee a waiting bill is in, in the other chamber after crossover', () => {
    const line = billWhenLine(
      bill({ status: 'crossoverWaiting1', committee_assignment: 'EDU, WAM' }),
      [{ statustext: 'Referred to EDU, WAM', date: '3/1/2027' }],
      NAMES,
      NOW,
    );
    expect(line).toEqual({ lead: 'Waiting for 1st hearing', rest: ' in Senate Education' });
  });
  it('gives the Act number once the bill is law', () => {
    const line = billWhenLine(bill({ status: 'governorSigns' }), [{ statustext: 'Act 071, on 07/09/2027.', date: '7/9/2027' }], NAMES, NOW);
    expect(line.lead + line.rest).toBe('Signed into law as Act 71');
  });
});

describe('billWhereLine', () => {
  const at = (text: string) => [{ statustext: text, date: '2/9/2027' }];
  it('says who has it and who is next', () => {
    expect(billWhereLine(bill(), at(HEARING), NAMES)).toEqual({
      lead: 'House Agriculture',
      rest: ' has it now. House Education comes next, then House Finance.',
    });
  });
  it('says who deferred it, and that the companion goes on', () => {
    const line = billWhereLine(
      bill({ bill_number: 'SB2377', status: 'waiting2', dead: true, committee_assignment: 'EDU, WAM', companion: live }),
      at('The committee on WAM recommend(s) that the measure be deferred.'),
      NAMES,
    );
    expect(line).toEqual({ lead: 'Senate Ways and Means', rest: ' deferred it, so it stopped here. HB 1427 is still moving.' });
  });
  it('explains the stage once committees are done', () => {
    expect(billWhereLine(bill({ status: 'transmittedGovernor' }), [], NAMES, { description: 'Sent to the Governor.' })).toEqual({
      lead: '',
      rest: 'Sent to the Governor.',
    });
  });
});
