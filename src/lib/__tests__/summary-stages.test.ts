import { describe, it, expect } from 'vitest';
import { stageIndexAt, summaryStages } from '@/lib/ai/summary-stages';

describe('summaryStages', () => {
  it('names the version being read', () => {
    const stages = summaryStages('version', 'SB903 SD1');
    expect(stages.map((s) => s.label)).toEqual([
      'Reading the full text of SB903 SD1…',
      'Finding key terms and changes…',
      'Writing the plain-language summary…',
    ]);
  });

  it('has three stages for every kind, starting at zero and in order', () => {
    for (const kind of ['version', 'report', 'diff'] as const) {
      const stages = summaryStages(kind);
      expect(stages).toHaveLength(3);
      expect(stages[0].startsAtMs).toBe(0);
      expect(stages[1].startsAtMs).toBeLessThan(stages[2].startsAtMs);
    }
  });
});

describe('stageIndexAt', () => {
  const stages = summaryStages('report');

  it('starts on the first stage and steps forward', () => {
    expect(stageIndexAt(stages, 0)).toBe(0);
    expect(stageIndexAt(stages, stages[1].startsAtMs)).toBe(1);
    expect(stageIndexAt(stages, stages[2].startsAtMs + 1)).toBe(2);
  });

  it('holds on the last stage however long the model takes', () => {
    expect(stageIndexAt(stages, 10 * 60_000)).toBe(2);
  });
});
