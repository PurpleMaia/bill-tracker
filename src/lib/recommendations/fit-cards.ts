/** The most recommendations shown at once. */
export const MAX_CARDS = 4;

/** Space between cards in the column, px. */
export const COLUMN_GAP = 8;
/** A card at its natural height, px: two title lines and a topic. */
export const CARD_HEIGHT = 112;
/** Below this a card leaves out its topic. */
const FULL_CARD = 106;
/** Two title lines and nothing else; shorter than this, one card fewer is shown. */
const SMALLEST_CARD = 82;

const ROW_GAP = 12;
const NARROWEST_CARD = 212;

/** Height of a column holding `total` bills with room to spare. */
export function columnHeight(total: number): number {
  const n = Math.min(MAX_CARDS, total);
  return n * CARD_HEIGHT + Math.max(0, n - 1) * COLUMN_GAP;
}

/** How many of `total` cards fit a column this tall, and whether they must be the short kind. */
export function fitColumn(height: number, total: number): { count: number; short: boolean } {
  const room = Math.floor((height + COLUMN_GAP) / (SMALLEST_CARD + COLUMN_GAP));
  const count = Math.max(1, Math.min(room, MAX_CARDS, total));
  return { count, short: (height + COLUMN_GAP) / count - COLUMN_GAP < FULL_CARD };
}

/** How many cards fit side by side in a row this wide. */
export function fitRow(width: number): number {
  return Math.max(1, Math.min(MAX_CARDS, Math.floor((width + ROW_GAP) / (NARROWEST_CARD + ROW_GAP))));
}

/** First bill of the page at `offset`: the last page is always a full one. */
export function pageStart(offset: number, count: number, total: number): number {
  return Math.max(0, Math.min(offset, total - count));
}

/** Where Refresh goes next: the following page, or back to the start after the last. */
export function nextPage(offset: number, count: number, total: number): number {
  const next = pageStart(offset, count, total) + count;
  return next >= total ? 0 : next;
}
