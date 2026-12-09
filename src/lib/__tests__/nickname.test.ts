import { describe, it, expect } from 'vitest';
import { normalizeNickname, NICKNAME_MAX } from '@/lib/bills/nickname';

describe('normalizeNickname', () => {
  it('trims and accepts a normal nickname', () => {
    expect(normalizeNickname('  Farm to school  ')).toEqual({ ok: true, value: 'Farm to school' });
  });

  it('treats empty, whitespace and null as clearing the nickname', () => {
    expect(normalizeNickname('')).toEqual({ ok: true, value: null });
    expect(normalizeNickname('   ')).toEqual({ ok: true, value: null });
    expect(normalizeNickname(null)).toEqual({ ok: true, value: null });
  });

  it('collapses internal whitespace and newlines', () => {
    expect(normalizeNickname('Raw\n milk   bill')).toEqual({ ok: true, value: 'Raw milk bill' });
  });

  it('rejects over-long nicknames and non-strings', () => {
    expect(normalizeNickname('x'.repeat(NICKNAME_MAX + 1)).ok).toBe(false);
    expect(normalizeNickname('x'.repeat(NICKNAME_MAX)).ok).toBe(true);
    expect(normalizeNickname(42).ok).toBe(false);
    expect(normalizeNickname(undefined).ok).toBe(false);
  });
});
