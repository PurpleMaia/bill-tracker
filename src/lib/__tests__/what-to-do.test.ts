import { describe, it, expect } from 'vitest';
import { deriveWhatToDo, testimonyDueLine } from '@/lib/bills/what-to-do';
import type { BriefingStep } from '@/lib/bills/bill-briefing-facts';

const NOW = new Date('2027-02-10T19:00:00Z');
const HEARING = new Date('2027-02-12T19:00:00Z');
const testimony = { text: '', action: 'testimony' } as BriefingStep;
const diff = { text: '', action: 'diff' } as BriefingStep;
const contact = { text: 'Contact the committee chairs', action: 'contact' } as BriefingStep;
const base = (over: Partial<Parameters<typeof deriveWhatToDo>[0]> = {}) =>
  deriveWhatToDo({
    facts: { nextSteps: [testimony, diff, contact], testimony: { open: true, urgent: true, message: '' }, atConference: false },
    status: 'scheduled1',
    dead: false,
    latestDraftName: 'House Draft 1',
    hearingAt: HEARING,
    now: NOW,
    ...over,
  });

describe('testimonyDueLine', () => {
  it('counts down to a day before the hearing, in Hawaii time', () => {
    expect(testimonyDueLine(HEARING, NOW)).toBe('Due Thursday, Feb 11 at 9:00 AM, 24 hours from now');
  });
  it('says it is late inside the last day', () => {
    expect(testimonyDueLine(HEARING, new Date('2027-02-12T00:00:00Z'))).toBe('Late, so send it now. The hearing is Friday, Feb 12 at 9:00 AM');
  });
});

describe('deriveWhatToDo', () => {
  it('leads with testimony once a hearing is set, and does not ask for a hearing', () => {
    const items = base();
    expect(items.map((i) => i.kind)).toEqual(['testimony', 'compare', 'contact']);
    expect(items[2].title).toBe('Tell the committee chairs where you stand');
  });
  it('leads with asking for a hearing while the bill waits for one', () => {
    const items = base({
      status: 'waiting2',
      hearingAt: null,
      facts: { nextSteps: [testimony, diff, contact], testimony: { open: true, urgent: false, message: '' }, atConference: false },
    });
    expect(items.map((i) => i.kind)).toEqual(['contact', 'testimony', 'compare']);
    expect(items[0].title).toBe('Ask the committee chairs for a hearing');
  });
  it('leads a stopped bill to its live companion', () => {
    const items = base({
      dead: true,
      facts: { nextSteps: [diff], testimony: { open: false, urgent: false, message: '' }, atConference: false },
      companion: { id: 'c', bill_number: 'HB1427', year: 2027, status: 'scheduled1', enacted: false, dead: false },
    });
    expect(items.map((i) => i.title)).toEqual(['Follow HB 1427 instead', 'See what changed in House Draft 1']);
    expect(items[1].detail).toBe('The last draft before it stopped');
  });
});
