import { describe, it, expect } from 'vitest';
import { parseLoginIntent } from '@/lib/auth/login-intent';
import { billNextStep, testimonyButtonLabel } from '@/lib/bills/next-step';
import { trackedByTeammates } from '@/lib/bills/team-activity';
import { trackedMessage, type TrackTarget } from '@/lib/bills/track-target';
import { withTestimonyProgress, type TodoItem } from '@/lib/bills/what-to-do';
import { contactButtonLabel } from '@/lib/legislators/contact-stage';
import { fillPosition, starterDoc, starterIntro, STARTER_POSITION_PLACEHOLDER } from '@/lib/testimony/starter-text';
import { tiptapPlainText } from '@/lib/testimony/tiptap-text';
import { composeHeaderLines } from '@/lib/testimony-export/blocks';

const NOW = new Date('2026-02-10T19:00:00Z'); // Tue 9:00 AM in Hawaiʻi
const scheduled = (date: string): TrackTarget => ({
  id: 'b1', bill_number: 'SB2118', year: 2027, dead: false, current_bill_status: 'scheduled1', committee_assignment: 'AGR, WAM',
  latest_update: { statustext: `The committee(s) on AGR has scheduled a public hearing on ${date} 8:45AM; Conference Room 224.`, date: '2/8/2026' },
});
const message = (bill: TrackTarget, extra = {}) =>
  trackedMessage(bill, { orgName: null, isNew: true, teamTestified: false, now: NOW, ...extra });

describe('trackedMessage', () => {
  it('names the hearing and says late testimony should go now', () => {
    expect(message(scheduled('02-11-26'))).toEqual({
      title: 'SB 2118 is on your board',
      hearing: 'Wed, Feb 11 at 8:45 AM',
      next: 'Testimony is late, so send it now.',
      write: 'soon',
    });
  });
  it('gives the day to send it by when there is time', () => {
    const later = message(scheduled('02-20-26'));
    expect(later.next).toBe('Send testimony by Thursday, Feb 19.');
    expect(later.write).toBe('later');
  });
  it('leaves writing out once the viewer or their team has testified', () => {
    expect(message(scheduled('02-20-26'), { testimonyState: 'submitted' }).write).toBeNull();
    expect(message(scheduled('02-20-26'), { teamTestified: true }).write).toBeNull();
  });
  it('only says it worked when little is known, or it was there already', () => {
    expect(message({ id: 'x', bill_number: 'HB12' })).toEqual({ title: 'HB 12 is on your board', hearing: null, next: null, write: null });
    expect(message({ id: 'x', bill_number: 'HB12' }, { isNew: false, orgName: 'Kōkua' }).title).toBe('HB 12 was already on Kōkua’s board');
  });
});

describe('a teammate has testified', () => {
  const bill = { final_veto: false, conferees_named: undefined, ...scheduled('02-11-26') } as unknown as Parameters<typeof billNextStep>[0];
  const step = (extra = {}) => billNextStep(bill, { act: true, contacts: null, now: NOW, teamTestified: true, ...extra });
  it('still offers testimony, but nothing is late', () => {
    expect(step()).toMatchObject({ testimony: true, soon: false, teamDone: true });
    expect(step({ teamTestified: false })).toMatchObject({ testimony: true, soon: true, teamDone: false });
  });
  it('keeps the deadline on a draft of your own', () => {
    expect(step({ testimonyState: 'draft' })).toMatchObject({ soon: true, teamDone: false });
  });
  it('labels the button to match', () => {
    expect(testimonyButtonLabel({ teamDone: true })).toBe('Add your own testimony');
    expect(testimonyButtonLabel({ teamDone: false })).toBe('Write testimony');
    expect(testimonyButtonLabel({ state: 'draft', teamDone: false })).toBe('Finish your draft');
  });
  it('moves testimony down the bill’s to-do list and drops its deadline', () => {
    const todo: TodoItem[] = [
      { kind: 'testimony', title: 'Testimony is open', detail: 'Due soon', due: true },
      { kind: 'contact', title: 'Ask', detail: null },
    ];
    const list = withTestimonyProgress(todo, { team: ['Kai'] });
    expect(list.map((i) => i.kind)).toEqual(['contact', 'testimony']);
    expect(list[1]).toMatchObject({ title: 'Kai testified for your team', label: 'Add your own testimony' });
    expect(list[1].due).toBeUndefined();
    expect(withTestimonyProgress(todo, { mine: 'submitted', team: ['Kai'] })[1].title).toBe('You testified');
    expect(withTestimonyProgress(todo, { team: [] })).toEqual(todo);
  });
});

describe('trackedByTeammates', () => {
  const kai = { id: 'k', name: 'Kai', username: 'kai1' };
  it('names others only when the viewer isn’t one of them', () => {
    expect(trackedByTeammates([kai, { id: 'n', username: 'noe' }], 'me')).toBe('Kai and noe');
    expect(trackedByTeammates([kai], 'k')).toBeNull();
    expect(trackedByTeammates([], 'me')).toBeNull();
  });
});

describe('contactButtonLabel', () => {
  it('names the Governor only while the bill is with them', () => {
    expect(contactButtonLabel('governor')).toBe('Contact Governor');
    expect(contactButtonLabel('intentToVeto')).toBe('Contact Governor');
    for (const stage of ['hearing', 'conference', 'override', null] as const) expect(contactButtonLabel(stage)).toBe('Contact legislator');
  });
});

describe('parseLoginIntent', () => {
  const at = NOW.getTime();
  const stored = (over = {}) => JSON.stringify({ kind: 'track', bill: { id: 'b', bill_number: 'SB1' }, from: '/find-bills', at, ...over });
  it('reads what was stored', () => {
    expect(parseLoginIntent(stored(), at)?.kind).toBe('track');
  });
  it('reads a follow, which names an organization', () => {
    expect(parseLoginIntent(stored({ kind: 'follow', bill: undefined, org: { tenantId: 't', name: 'Farm Alliance' } }), at)?.kind).toBe('follow');
    expect(parseLoginIntent(stored({ kind: 'follow' }), at)).toBeNull();
  });
  it('ignores old, unknown and broken values', () => {
    expect(parseLoginIntent(stored(), at + 61 * 60 * 1000)).toBeNull();
    expect(parseLoginIntent(stored({ kind: 'delete' }), at)).toBeNull();
    expect(parseLoginIntent(stored({ bill: {} }), at)).toBeNull();
    expect(parseLoginIntent('{', at)).toBeNull();
    expect(parseLoginIntent(null, at)).toBeNull();
  });
});

describe('testimony with no position yet', () => {
  const input = { authorName: 'Jane Doe', position: null, billNumber: 'HB 1', billTitle: null };
  it('never assumes a side', () => {
    expect(starterIntro(input)).toBe('My name is Jane Doe. [where you stand on] HB 1.');
    expect(composeHeaderLines({ billNumber: 'HB 1', billTitle: '', committee: null, position: null, authorName: 'J', organization: '', dateStr: '' })[0]).toBe('Testimony on HB 1');
  });
  it('fills the choice in and keeps what was written', () => {
    const doc = starterDoc(input);
    doc.content.push({ type: 'paragraph', content: [{ type: 'text', text: 'My farm.', marks: [{ type: 'bold' }] }] });
    const text = tiptapPlainText(fillPosition(doc, 'oppose'));
    expect(text).toContain('I am in opposition to HB 1.');
    expect(text).toContain('My farm.');
    expect(text).not.toContain(STARTER_POSITION_PLACEHOLDER);
  });
});
