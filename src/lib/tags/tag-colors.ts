// PURE tag colours: the ones the app offers, and text that stays readable on
// whatever colour an org picked.

/** Drawn from the palette, each dark enough for white text. No red: that means failed. */
export const TAG_COLORS = [
  { name: 'Dark blue', value: '#285e6b' },
  { name: 'Green', value: '#307833' },
  { name: 'Olive', value: '#6a6d35' },
  { name: 'Brown', value: '#8a6228' },
  { name: 'Orange', value: '#b5522a' },
  { name: 'Rose', value: '#9a4c56' },
  { name: 'Purple', value: '#6f4d78' },
  { name: 'Blue', value: '#3d62a3' },
] as const;

/** For a tag saved without a colour. */
export const DEFAULT_TAG_COLOR: string = TAG_COLORS[0].value;

const INK = '#2b3634';

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Fill and text colour of a tag: white text, or dark where that reads better. */
export function tagStyle(color: string | null | undefined): { backgroundColor: string; color: string } {
  const backgroundColor = color || DEFAULT_TAG_COLOR;
  if (!/^#[0-9a-f]{6}$/i.test(backgroundColor)) return { backgroundColor, color: '#ffffff' };
  const dark = contrast(backgroundColor, INK) > contrast(backgroundColor, '#ffffff');
  return { backgroundColor, color: dark ? INK : '#ffffff' };
}

/** The first offered colour no tag has yet, so new tags start out easy to tell apart. */
export function nextTagColor(used: readonly (string | null | undefined)[]): string {
  const taken = new Set(used.map((c) => c?.toLowerCase()));
  return TAG_COLORS.find(({ value }) => !taken.has(value))?.value ?? DEFAULT_TAG_COLOR;
}
