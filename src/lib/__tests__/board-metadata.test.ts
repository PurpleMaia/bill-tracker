import { describe, it, expect } from 'vitest';
import { boardMetadata } from '@/lib/boards/board-metadata';

describe('boardMetadata', () => {
  it('previews a public board with its name, leaving the tab title alone', () => {
    const m = boardMetadata({ name: 'Food+', description: 'We grow food.' });
    expect(m.title).toBeUndefined();
    expect(m.description).toBe('We grow food.');
    expect(m.openGraph?.title).toBe('Food+’s Tracker · Hawaiʻi Bill Tracker');
  });

  it('falls back to a generic description', () => {
    expect(boardMetadata({ name: 'Food+', description: '' }).description).toBe(
      'Bills Food+ is tracking in the Hawaiʻi legislature.',
    );
  });

  it('says nothing about private or unknown boards', () => {
    expect(boardMetadata(null)).toEqual({});
  });
});
