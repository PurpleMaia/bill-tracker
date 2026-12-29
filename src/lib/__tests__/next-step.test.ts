import { describe, expect, it } from 'vitest';
import { billNextStep } from '@/lib/bills/next-step';
import type { Bill } from '@/types/legislation';
import type { LegislatorContact } from '@/types/contacts';

// The live session, which borrows the 2026 deadline calendar until its own is published.
const NOW = new Date('2026-02-10T19:00:00Z');
const bill = (over: Partial<Bill> = {}) => ({
  id: 'b', bill_number: 'SB1', year: 2027, dead: false, current_bill_status: 'introduced', committee_assignment: 'HHS, WAM',
  latest_update: { date: '2026-02-01', statustext: 'Referred to HHS, WAM.' }, final_veto: false, ...over,
}) as Bill;
const scheduled = (day: string) => bill({
  current_bill_status: 'scheduled1',
  latest_update: { date: '2026-02-09', statustext: `The committee(s) on WAM has scheduled a public hearing on ${day} 10:00AM; Conference Room 211 & Videoconference.` } as Bill['latest_update'],
});
const next = (b: Bill, over: Partial<Parameters<typeof billNextStep>[1]> = {}) =>
  billNextStep(b, { act: true, contacts: [], now: NOW, ...over });

describe('billNextStep', () => {
  it('asks for testimony while a hearing is open, filled only within two days', () => {
    expect(next(scheduled('02-20-26'))).toMatchObject({ action: 'testimony', soon: false });
    expect(next(scheduled('02-12-26'))).toMatchObject({ action: 'testimony', soon: true });
  });
  it('has nothing left to do once testimony is in', () => {
    expect(next(scheduled('02-20-26'), { testimonyState: 'submitted' }).testimony).toBe(false);
  });
  it('asks for a hearing while a bill waits for one', () => {
    expect(next(bill())).toMatchObject({ action: 'contact', contactStage: 'hearing', needsHearingBy: true });
  });
  it('does not ask while contacts load, or once someone made contact', () => {
    expect(next(bill(), { contacts: null }).action).toBeNull();
    const contact = { billId: 'b', stage: 'hearing', contactedAt: '2026-02-05T00:00:00Z', createdAt: '2026-02-05T00:00:00Z' } as unknown as LegislatorContact;
    expect(next(bill(), { contacts: [{ ...contact, billId: 'other' }] }).action).toBe('contact');
  });
  it('asks nothing about a bill from a past session', () => {
    expect(next(bill({ year: 2026 }))).toMatchObject({ action: null, contact: false, contactStage: null });
    expect(next(bill({ archived: true })).action).toBeNull();
    expect(next({ ...scheduled('02-20-26'), year: 2026 })).toMatchObject({ action: null, testimony: false });
    expect(next(bill({ year: 2026, current_bill_status: 'transmittedGovernor' })).action).toBeNull();
  });
  it('asks nothing of someone who cannot act, or about a failed bill', () => {
    expect(next(bill(), { act: false }).action).toBeNull();
    expect(next(bill({ dead: true }))).toMatchObject({ action: null, nextDeadline: null, testimonyDeadline: null });
  });
});
