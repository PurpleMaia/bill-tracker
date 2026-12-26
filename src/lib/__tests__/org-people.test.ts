import { describe, expect, it } from 'vitest';
import { currentTrackers, expiresIn, onlyTrackedBy, openInvites, orderForAssigning, type OrgInvite } from '@/lib/tenants/org-people';
import type { BillWithInterns } from '@/types/admin';

const NOW = new Date('2027-02-10T19:00:00Z');
const invite = (email: string, over: Partial<OrgInvite> = {}): OrgInvite => ({
  id: email + (over.created_at ?? ''), email, token: 't', status: 'pending', invited_by_username: 'kai',
  created_at: '2027-02-09T19:00:00Z', expires_at: '2027-02-11T19:00:00Z', ...over,
});
const bill = (bill_number: string, people: [string, boolean][], dead = false, current_status = 'introduced') => ({
  bill_id: bill_number, bill_number, dead, current_status,
  tracked_by: people.map(([id, is_member]) => ({ id, username: id, email: '', adopted_at: null, is_member })),
}) as unknown as BillWithInterns;

describe('openInvites', () => {
  it('says which are waiting, expired or declined', () => {
    const open = openInvites([
      invite('a@x.org'),
      invite('b@x.org', { expires_at: '2027-02-10T18:00:00Z' }),
      invite('c@x.org', { status: 'declined' }),
    ], [], NOW);
    expect(open.map((i) => i.state)).toEqual(['waiting', 'expired', 'declined']);
  });
  it('keeps only the newest per address', () => {
    const old = invite('a@x.org', { status: 'revoked', created_at: '2027-02-01T00:00:00Z' });
    expect(openInvites([old, invite('A@x.org')], [], NOW)).toHaveLength(1);
    // Taken back after an earlier one expired: nothing to show.
    expect(openInvites([invite('a@x.org', { status: 'revoked' }), { ...old, status: 'pending' }], [], NOW)).toEqual([]);
  });
  it('drops people who joined', () => {
    expect(openInvites([invite('a@x.org', { status: 'accepted' }), invite('b@x.org')], ['B@x.org'], NOW)).toEqual([]);
  });
});

describe('expiresIn', () => {
  it('counts hours, then days', () => {
    expect(expiresIn('2027-02-10T20:00:00Z', NOW)).toBe('expires in 1 hour');
    expect(expiresIn('2027-02-12T19:00:00Z', NOW)).toBe('expires in 2 days');
  });
});

describe('who has which bill', () => {
  const bills = [bill('HB10', [['kai', true]]), bill('HB9', [['kai', true], ['noe', true]]), bill('SB1', [['gone', false]]), bill('HB1', [], true), bill('HB2', [], false, 'governorSigns')];
  it('puts bills that need someone first and finished ones last', () => {
    expect(orderForAssigning(bills).map((b) => b.bill_number)).toEqual(['SB1', 'HB9', 'HB10', 'HB1', 'HB2']);
  });
  it('ignores people who left', () => {
    expect(currentTrackers(bills[2])).toEqual([]);
    expect(onlyTrackedBy(bills, 'kai').map((b) => b.bill_number)).toEqual(['HB10']);
  });
});
