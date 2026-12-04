/**
 * Paging for the recommendations panel: it shows only as many cards as fit on
 * screen (no scrolling), and Refresh rotates to the next set.
 */

/** `size` items starting at `offset`, wrapping past the end; never repeats an item. */
export function pageWindow<T>(items: T[], offset: number, size: number): T[] {
  if (items.length === 0 || size <= 0) return [];
  const count = Math.min(size, items.length);
  return Array.from({ length: count }, (_, i) => items[(offset + i) % items.length]);
}

/** Offset of the next set after a refresh; 0 when the whole list already fits. */
export function nextOffset(offset: number, size: number, total: number): number {
  if (total === 0 || size >= total) return 0;
  return (offset + size) % total;
}

/**
 * Which recommendations are on screen, as 1-based positions in the ranked list:
 * "3 of 23", "1–5 of 23", or, when the set wraps past the end, "21–23, 1–2 of 23".
 */
export function pageRangeLabel(offset: number, shown: number, total: number): string {
  if (total <= 0 || shown <= 0) return `0 of ${Math.max(total, 0)}`;
  const count = Math.min(shown, total);
  const start = (offset % total) + 1;
  const end = start + count - 1;
  const span = (a: number, b: number) => (a === b ? `${a}` : `${a}–${b}`);
  const range = end <= total ? span(start, end) : `${span(start, total)}, ${span(1, end - total)}`;
  return `${range} of ${total}`;
}
