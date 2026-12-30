import { describe, expect, it } from 'vitest';
import { boardSummary, initials, isActiveBill, planCommunity, searchCommunity } from '@/lib/boards/community';
import { LIVE_SESSION_YEARS } from '@/lib/bills/search-params';
import type { BillSearchResult } from '@/types/legislation';
import type { Community, CommunityOrg } from '@/types/tenant';

const YEAR = LIVE_SESSION_YEARS[0];
const bill = (id: string, over: Partial<BillSearchResult> = {}): BillSearchResult => ({
  id, bill_number: id, bill_title: 'RELATING TO WATER', description: '', year: YEAR, bill_status: 'introduced', dead: false,
  bill_url: '', updated_at: null, nickname: null, committee_assignment: null, latest_update: null, is_tracked: false, ...over,
});
const org = (tenantId: string, billIds: string[], over: Partial<CommunityOrg> = {}): CommunityOrg => ({
  tenantId, name: tenantId, slug: tenantId, description: '', isFollowing: false, billCount: billIds.length, billIds, ...over,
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
  it('shows bills the viewer lacks, those already in the top row last', () => {
    expect(plan.orgs[1].bills).toEqual(['HB2', 'HB5', 'HB1']);
    expect(plan.orgs[0].bills).toEqual([]);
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
