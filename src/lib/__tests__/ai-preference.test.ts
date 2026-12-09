import { describe, it, expect } from 'vitest';
import {
  AI_PREFERENCES,
  canGenerateAiSummaries,
  canViewAiSummaries,
  isAiPreference,
} from '@/lib/ai/ai-preference';

describe('canViewAiSummaries', () => {
  it('lets generate and view users see shared summaries', () => {
    expect(canViewAiSummaries('generate')).toBe(true);
    expect(canViewAiSummaries('view')).toBe(true);
  });

  it('treats signed-out viewers (no preference) as view-only', () => {
    expect(canViewAiSummaries(null)).toBe(true);
    expect(canViewAiSummaries(undefined)).toBe(true);
  });

  it('hides summaries from users who turned AI off', () => {
    expect(canViewAiSummaries('off')).toBe(false);
  });
});

describe('canGenerateAiSummaries', () => {
  it('only allows the generate position', () => {
    expect(canGenerateAiSummaries('generate')).toBe(true);
    expect(canGenerateAiSummaries('view')).toBe(false);
    expect(canGenerateAiSummaries('off')).toBe(false);
    expect(canGenerateAiSummaries(null)).toBe(false);
  });
});

describe('isAiPreference', () => {
  it('accepts exactly the three positions', () => {
    for (const p of AI_PREFERENCES) expect(isAiPreference(p)).toBe(true);
    expect(isAiPreference('on')).toBe(false);
    expect(isAiPreference(true)).toBe(false);
    expect(isAiPreference(undefined)).toBe(false);
  });
});

describe('stripping AI text for viewers who turned AI off', () => {
  it('removes the card headline from every bill and leaves the rest', async () => {
    const { withoutAiHeadlines } = await import('@/lib/ai/ai-preference');
    const bills = [{ id: 'a', ai_headline: 'Schools buy local', description: 'd' }, { id: 'b', ai_headline: null, description: 'e' }];
    expect(withoutAiHeadlines(bills)).toEqual([
      { id: 'a', ai_headline: null, description: 'd' },
      { id: 'b', ai_headline: null, description: 'e' },
    ]);
    // input untouched
    expect(bills[0].ai_headline).toBe('Schools buy local');
  });

  it('removes version and report summaries from bill details', async () => {
    const { withoutAiText } = await import('@/lib/ai/ai-preference');
    const details = {
      ai_headline: 'h',
      versions: [{ id: 'v', aiSummary: 's', aiHeadline: 'h' }],
      reports: [{ id: 'r', aiSummary: 's' }],
    };
    expect(withoutAiText(details)).toEqual({
      ai_headline: null,
      versions: [{ id: 'v', aiSummary: null, aiHeadline: null }],
      reports: [{ id: 'r', aiSummary: null }],
    });
  });
});
