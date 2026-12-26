import { describe, expect, it } from 'vitest';
import { cardUpdate, deadlineShort, shortStatusText, spellOutCountdown, trackerLabel } from '@/lib/bills/card-facts';

describe('shortStatusText', () => {
  it('drops the committees when the card already lists them', () => {
    expect(shortStatusText('Referred to HHS, WAM, referral sheet 4', 'HHS, WAM')).toBe('Sent to committee');
    expect(shortStatusText('Re-referred to HLT/CPN, WAM.', 'HLT/CPN, WAM')).toBe('Sent to new committees');
  });
  it('keeps them when they differ', () => {
    expect(shortStatusText('Referred to AGR, FIN, referral sheet 4', 'AGR')).toBe('Sent to AGR, FIN');
  });
  it('reads committee votes', () => {
    expect(shortStatusText('The committee on WAM recommend(s) that the measure be deferred.')).toBe('Deferred by WAM');
    expect(shortStatusText('The committee(s) on AGR recommend(s) that the measure be PASSED, WITH AMENDMENTS. The votes were as follows: 5 Aye(s)')).toBe('Passed by AGR with amendments');
    expect(shortStatusText('The committees on HLT/HSH recommend that the measure be PASSED, UNAMENDED.')).toBe('Passed by HLT/HSH');
  });
  it('leaves other text alone, minus the report number', () => {
    expect(shortStatusText('Reported from AGR (Stand. Com. Rep. No. 112) as amended in HD 1.')).toBe('Reported from AGR as amended in HD 1.');
    expect(shortStatusText('Carried over to 2027 Regular Session.')).toBe('Carried over to 2027 Regular Session.');
  });
});

describe('cardUpdate', () => {
  const hearing = { statustext: 'Bill scheduled to be heard by WAM on Thursday, 02-18-27 10:01AM in conference room 211.', date: '2/9/2027' };
  const now = new Date('2027-02-10T19:00:00Z');
  it('leads with the hearing, not the day it was posted', () => {
    expect(cardUpdate(hearing, { status: 'scheduled2' }, now)).toEqual({ lead: 'Hearing Thu, Feb 18, 10:01 AM', rest: 'by WAM' });
  });
  it('says so once it was held', () => {
    expect(cardUpdate(hearing, { status: 'scheduled2' }, new Date('2027-02-19T19:00:00Z')).lead).toBe('Heard Thu, Feb 18');
  });
  it('names a conference meeting', () => {
    const c = { ...hearing, statustext: 'Bill scheduled to be heard by Conference Committee on Saturday, 02-20-27 1:30PM in conference room 224.' };
    expect(cardUpdate(c, { status: 'conferenceScheduled' }, now).rest).toBe('in conference');
  });
  it('is otherwise the last thing that happened', () => {
    expect(cardUpdate({ statustext: 'Introduced and Pass First Reading.', date: '2/9/2027' }, { status: 'introduced' }, now).rest).toBe('· Introduced');
  });
});

describe('countdowns', () => {
  it('spells out the unit', () => {
    expect(spellOutCountdown('due in 8d')).toBe('due in 8 days');
    expect(spellOutCountdown('due in 1h')).toBe('due in 1 hour');
    expect(spellOutCountdown('late, send it now')).toBe('late, send it now');
  });
  it('counts days only when a deadline is close', () => {
    expect(deadlineShort('2027-02-19', 9)).toBe('9 days left');
    expect(deadlineShort('2027-02-19', 1)).toBe('1 day left');
    expect(deadlineShort('2027-02-19', 0)).toBe('by today');
    expect(deadlineShort('2027-02-19', 30)).toBe('by Feb 19');
  });
});

describe('trackerLabel', () => {
  const kai = { id: 'a', username: 'kai', email: null };
  it('says nothing when it is only you', () => {
    expect(trackerLabel([kai], 1, 'a')).toBeNull();
    expect(trackerLabel([], 0, 'a')).toBeNull();
  });
  it('names the one other person, or counts them', () => {
    expect(trackerLabel([kai], 1, 'b')).toBe('Tracked by kai');
    expect(trackerLabel([kai, { ...kai, id: 'b' }], 2, 'a')).toBe('Tracked by 2');
  });
});
