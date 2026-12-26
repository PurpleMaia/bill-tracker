import { describe, expect, it } from 'vitest';
import { contrast, DEFAULT_TAG_COLOR, nextTagColor, TAG_COLORS, tagStyle } from '@/lib/tags/tag-colors';

describe('tag colours', () => {
  it('offers only colours that hold white text', () => {
    for (const { value } of TAG_COLORS) expect(contrast(value, '#ffffff')).toBeGreaterThanOrEqual(4.5);
  });
  it('uses dark text on a light colour and white on a dark one', () => {
    expect(tagStyle('#ffe066').color).toBe('#2b3634');
    expect(tagStyle('#285e6b').color).toBe('#ffffff');
  });
  it('falls back for a missing colour and leaves other formats alone', () => {
    expect(tagStyle(null).backgroundColor).toBe(DEFAULT_TAG_COLOR);
    expect(tagStyle('teal')).toEqual({ backgroundColor: 'teal', color: '#ffffff' });
  });
  it('starts a new tag on an unused colour', () => {
    expect(nextTagColor([TAG_COLORS[0].value.toUpperCase(), null])).toBe(TAG_COLORS[1].value);
    expect(nextTagColor(TAG_COLORS.map((c) => c.value))).toBe(DEFAULT_TAG_COLOR);
  });
});
