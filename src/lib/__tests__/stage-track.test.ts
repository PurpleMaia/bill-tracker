import { describe, it, expect } from 'vitest';
import { STAGE_TRACK, deriveStageTrack } from '@/lib/bills/stage-track';
import { KANBAN_COLUMNS } from '@/lib/bills/kanban-columns';

const states = (status: string | null, dead = false) =>
  deriveStageTrack(status, dead).sections.flatMap((s) => s.steps.map((st) => st.state));

describe('STAGE_TRACK', () => {
  it('places every non-terminal kanban status on exactly one step', () => {
    const terminal = new Set(['unassigned', 'governorSigns', 'lawWithoutSignature']);
    for (const col of KANBAN_COLUMNS) {
      if (terminal.has(col.id)) continue;
      const hits = STAGE_TRACK.flatMap((s) => s.steps).filter((st) => st.statuses.includes(col.id as never));
      expect(hits, col.id).toHaveLength(1);
    }
  });

  it('has 13 steps across four sections', () => {
    expect(STAGE_TRACK.map((s) => s.steps.length)).toEqual([4, 4, 3, 2]);
  });
});

describe('deriveStageTrack', () => {
  it('marks introduced as done and the first committee as current for a new bill', () => {
    expect(states('introduced').slice(0, 3)).toEqual(['done', 'current', 'upcoming']);
  });

  it('waits on the 2nd committee in the first chamber', () => {
    const track = deriveStageTrack('scheduled2', false);
    expect(states('scheduled2').slice(0, 4)).toEqual(['done', 'done', 'current', 'upcoming']);
    expect(track.sections[0].active).toBe(true);
    expect(track.currentStep?.label).toBe('2nd committee');
  });

  it('marks the stopping step failed for a dead bill', () => {
    const s = states('crossoverDeferred2', true);
    expect(s.slice(0, 5).every((x) => x === 'done')).toBe(true);
    expect(s[5]).toBe('failed');
    expect(s.slice(6).every((x) => x === 'upcoming')).toBe(true);
    expect(deriveStageTrack('crossoverDeferred2', true).sections[1].active).toBe(true);
  });

  it('fills the whole track for an enacted bill', () => {
    const track = deriveStageTrack('governorSigns', false);
    expect(track.enacted).toBe(true);
    expect(track.currentStep).toBeNull();
    expect(states('lawWithoutSignature').every((x) => x === 'done')).toBe(true);
  });

  it('leaves everything upcoming for an unknown status', () => {
    expect(states(null).every((x) => x === 'upcoming')).toBe(true);
    expect(states('unassigned').every((x) => x === 'upcoming')).toBe(true);
  });
});
