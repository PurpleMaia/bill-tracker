import { describe, it, expect } from 'vitest';
import { byDraftUrgency, byHearing, draftRow, prospectRow } from '@/lib/testimony/testimony-rows';
import type { TestimonyListItem, TestimonyProspect } from '@/types/testimony';

const NOW = new Date('2026-02-10T18:00:00Z');
const HEARING = 'The committee(s) on EDN has scheduled a public hearing on 02-12-26 9:00AM; Room 309.';

const draft = (o: Partial<TestimonyListItem> = {}) =>
  ({
    id: 'd', billId: 'b', billNumber: 'HB1', year: 2026, billStatus: 'scheduled1', committeeAssignment: 'EDN, FIN',
    dead: false, isCurrentRound: true, currentRoundLabel: 'Senate · AGL', latestStatusText: HEARING, updatedAt: '2026-02-01', ...o,
  }) as TestimonyListItem;
const prospect = (o: Partial<TestimonyProspect> = {}) =>
  ({
    billId: 'b', billNumber: 'HB1', year: 2026, billStatus: 'scheduled1', committeeAssignment: 'EDN, FIN',
    latestStatusText: HEARING, scheduled: true, ...o,
  }) as TestimonyProspect;

describe('draftRow', () => {
  it('counts down to the hearing it is for', () => {
    const row = draftRow(draft(), NOW);
    expect(row).toMatchObject({ closed: false, urgent: true });
    expect(row.hearingAt?.toISOString()).toBe('2026-02-12T19:00:00.000Z');
  });
  it('closes once the hearing is held or the bill has moved on', () => {
    expect(draftRow(draft(), new Date('2026-02-13T00:00:00Z')).closed).toBe(true);
    const moved = draftRow(draft({ isCurrentRound: false }), NOW);
    expect(moved).toMatchObject({ closed: true, hearingAt: null });
    expect(moved.closedNote).toContain('Senate · AGL');
  });
  it('ignores the last committee’s notice while waiting on the next one', () => {
    expect(draftRow(draft({ billStatus: 'waiting2' }), new Date('2026-02-13T00:00:00Z'))).toMatchObject({ closed: false, hearingAt: null });
  });
  it('leaves the reason to the row when the bill failed', () => {
    expect(draftRow(draft({ dead: true }), NOW)).toMatchObject({ closed: true, closedNote: null });
  });
});

describe('prospectRow', () => {
  it('drops a bill whose hearing has been held', () => {
    expect(prospectRow(prospect(), new Date('2026-02-13T00:00:00Z'))).toBeNull();
  });
  it('gives a waiting bill its next deadline instead', () => {
    const row = prospectRow(prospect({ billStatus: 'introduced', scheduled: false, latestStatusText: null }), NOW);
    expect(row?.hearingAt).toBeNull();
    expect(row?.nextDeadline?.date).toMatch(/^2026-/);
  });
});

describe('order', () => {
  it('leads with the soonest hearing, then ones with no time yet', () => {
    const at = (billNumber: string, iso: string | null) => ({ item: { billNumber }, hearingAt: iso ? new Date(iso) : null });
    const rows = [at('HB9', null), at('HB2', '2026-02-14T00:00:00Z'), at('HB1', '2026-02-12T00:00:00Z')];
    expect(rows.sort(byHearing).map((r) => r.item.billNumber)).toEqual(['HB1', 'HB2', 'HB9']);
  });
  it('sinks closed drafts', () => {
    const rows = [draftRow(draft({ id: 'old', isCurrentRound: false }), NOW), draftRow(draft({ id: 'now' }), NOW)];
    expect(rows.sort(byDraftUrgency).map((r) => r.item.id)).toEqual(['now', 'old']);
  });
});
