import { describe, expect, it } from 'vitest';
import { addedWhen, boardSummary, initials, isActiveBill, lastAdded, listedAbove, planCommunity, recentlyAdded, searchCommunity } from '@/lib/boards/community';
import { LIVE_SESSION_YEARS } from '@/lib/bills/search-params';
import type { BillSearchResult } from '@/types/legislation';
import type { Community, CommunityOrg } from '@/types/tenant';

const YEAR = LIVE_SESSION_YEARS[0];
const bill = (id: string, over: Partial<BillSearchResult> = {}): BillSearchResult => ({
  id, bill_number: id, bill_title: 'RELATING TO WATER', description: '', year: YEAR, bill_status: 'introduced', dead: false,
  bill_url: '', updated_at: null, nickname: null, committee_assignment: null, latest_update: null, is_tracked: false, ...over,
});
const org = (tenantId: string, billIds: string[], over: Partial<CommunityOrg> = {}): CommunityOrg => ({
  tenantId, name: tenantId, slug: tenantId, description: '', isFollowing: false, billCount: billIds.length, billIds,
  addedOn: billIds.map(() => ''), ...over,
});
const community = (orgs: CommunityOrg[], bills: BillSearchResult[]): Community => ({ orgs, bills, compares: true, mine: null });

describe('isActiveBill', () => {
  it('leaves out bills that stopped, passed or are from a past session', () => {
    expect(isActiveBill(bill('HB1'))).toBe(true);
    expect(isActiveBill(bill('HB1', { dead: true }))).toBe(false);
    expect(isActiveBill(bill('HB1', { bill_status: 'governorSigns' }))).toBe(false);
    expect(isActiveBill(bill('HB1', { bill_status: 'vetoList' }))).toBe(false);
    expect(isActiveBill(bill('HB1', { year: YEAR - 1 }))).toBe(false);
  });
});

describe('planCommunity', () => {
  const bills = [
    bill('HB1'), bill('HB2'), bill('HB3', { is_tracked: true }), bill('HB4', { dead: true }), bill('HB5'),
  ];
  const plan = planCommunity(community(
    [org('A', ['HB1', 'HB3', 'HB4']), org('B', ['HB1', 'HB2', 'HB3', 'HB4', 'HB5']), org('C', ['HB3'], { isFollowing: true }), org('D', [])],
    bills,
  ));
  it('leads with untracked, active bills more than one organization has', () => {
    expect(plan.top).toEqual(['HB1']);
  });
  it('lists followed organizations first, then the most new bills, and empty ones apart', () => {
    expect(plan.orgs.map((o) => o.tenantId)).toEqual(['C', 'B', 'A']);
    expect(plan.empty).toEqual(['D']);
  });
  it('shows each bill the viewer lacks once, and names the ones already higher up', () => {
    expect(plan.orgs[1]).toMatchObject({ bills: ['HB2', 'HB5'], above: ['HB1'], best: ['HB1', 'HB2', 'HB5'] });
    expect(plan.orgs[2]).toMatchObject({ bills: [], above: ['HB1'], best: ['HB1'] });
    expect(plan.orgs[0]).toMatchObject({ bills: [], above: [], best: [] });
  });
  it('puts the soonest hearing first, and hearings that passed with the rest', () => {
    const heard = (id: string, day: string) => bill(id, {
      bill_status: 'scheduled1',
      latest_update: { id, date: `1/20/${YEAR}`, chamber: 'H', statustext: `Bill scheduled to be heard by AGR on Wednesday, ${day}-${YEAR % 100} 9:00AM in House conference room 325.` } as BillSearchResult['latest_update'],
    });
    const list = [bill('HB1'), heard('HB2', '02-20'), heard('HB3', '02-11'), heard('HB4', '02-01')];
    const { orgs } = planCommunity(community([org('A', list.map((b) => b.id))], list), new Date(`${YEAR}-02-10T20:00:00Z`));
    expect(orgs[0].bills.slice(0, 2)).toEqual(['HB3', 'HB2']);
  });
});

describe('listedAbove', () => {
  it('names a few and counts the rest', () => {
    expect(listedAbove(['HB 1'])).toBe('HB 1 is listed above.');
    expect(listedAbove(['HB 1', 'HB 2', 'HB 3'])).toBe('HB 1, HB 2 and HB 3 are listed above.');
    expect(listedAbove(['HB 1', 'HB 2', 'HB 3', 'HB 4', 'HB 5'])).toBe('HB 1, HB 2, HB 3 and 2 more are listed above.');
  });
});

describe('recentlyAdded', () => {
  const list = [bill('HB1'), bill('HB2'), bill('HB3', { dead: true }), bill('HB4', { is_tracked: true })];
  const news = recentlyAdded(community([
    org('A', ['HB1', 'HB2', 'HB3'], { isFollowing: true, addedOn: ['2027-01-27', '2027-01-26', '2027-02-09'] }),
    org('B', ['HB1', 'HB4'], { isFollowing: true, addedOn: ['2027-02-09', '2027-02-08'] }),
    org('C', ['HB2'], { addedOn: ['2027-02-09'] }),
    org('D', ['HB2'], { isFollowing: true }),
  ], list), '2027-02-10');
  it('lists active bills followed organizations added in two weeks, newest first', () => {
    expect(news).toEqual([
      { tenantId: 'B', bills: ['HB1', 'HB4'], from: '2027-02-08', to: '2027-02-09' },
      { tenantId: 'A', bills: ['HB1'], from: '2027-01-27', to: '2027-01-27' },
    ]);
  });
  it('says when they were added', () => {
    const on = (day: string) => addedWhen({ from: day, to: day }, '2027-02-10');
    expect([on('2027-02-10'), on('2027-02-09'), on('2027-02-08')]).toEqual(['Today', 'Yesterday', 'Mon, Feb 8']);
    expect(addedWhen(news[0], '2027-02-10')).toBe('Since Feb 8');
  });
  it('says when an organization last added one', () => {
    const last = (...addedOn: string[]) => lastAdded(org('A', [], { addedOn }), '2027-02-10');
    expect(last('2027-01-22', '', '2027-01-14')).toBe('Last added a bill Jan 22');
    expect(last('2026-12-02')).toBe('Last added a bill Dec 2, 2026');
    expect(last('')).toBeNull();
  });
});

describe('boardSummary', () => {
  const bills = [bill('HB1'), bill('HB2', { is_tracked: true }), bill('HB3', { dead: true })];
  it('counts active bills, new and shared', () => {
    expect(boardSummary(org('A', ['HB1', 'HB2', 'HB3']), bills, true)).toEqual({ lead: '1 active bill you don’t track yet', shared: '1 you both track' });
    expect(boardSummary(org('A', ['HB1']), bills, true).shared).toBeNull();
  });
  it('says when there is nothing left to add', () => {
    expect(boardSummary(org('A', ['HB2', 'HB3']), bills, true).lead).toBe('You track all of their active bills');
    expect(boardSummary(org('A', ['HB2']), bills, true).lead).toBe('You track their one bill');
    expect(boardSummary(org('A', ['HB3']), bills, true).lead).toBe('No active bills right now');
  });
  it('only gives the total when there is nothing to compare with', () => {
    expect(boardSummary(org('A', ['HB1', 'HB2', 'HB3']), bills, false)).toEqual({ lead: '3 bills', shared: null });
  });
});

describe('searchCommunity', () => {
  const c = community(
    [org('Farm Alliance', ['SB2118', 'SB211']), org('Schools', ['SB2118'], { description: 'School meals' })],
    [bill('SB2118', { nickname: 'Invasive species' }), bill('SB211', { description: 'School gardens' })],
  );
  it('finds a bill by number, with the organizations tracking it', () => {
    const found = searchCommunity(c, 'sb 2118')!;
    expect(found.bills.map((b) => b.bill.id)).toEqual(['SB2118']);
    expect(found.bills[0].orgs.map((o) => o.tenantId)).toEqual(['Farm Alliance', 'Schools']);
    expect(searchCommunity(c, 'SB211')!.bills.map((b) => b.bill.id)).toEqual(['SB211', 'SB2118']);
  });
  it('finds bills and organizations by topic', () => {
    const found = searchCommunity(c, 'school')!;
    expect(found.bills.map((b) => b.bill.id)).toEqual(['SB211']);
    expect(found.orgs.map((o) => o.tenantId)).toEqual(['Schools']);
    expect(searchCommunity(c, 'invasive school')!.bills).toEqual([]);
  });
  it('is null when nothing is typed', () => expect(searchCommunity(c, '  ')).toBeNull());
});

describe('initials', () => {
  it('takes the first letter or digit of two words', () => {
    expect(initials('Example Farm Alliance')).toBe('EF');
    expect(initials('🌺 Aloha & 808')).toBe('A8');
    expect(initials('&')).toBe('?');
  });
});
