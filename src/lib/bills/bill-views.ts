// PURE rules for the "New" mark: has a bill moved since this person last opened it?

/** How many status updates each bill had when the user last saw it, keyed by bill id. */
export type SeenUpdates = Record<string, number>;

/** One bill as the user has now seen it. */
export interface BillView {
  billId: string;
  updates: number;
}

/** The most bills one save may carry; a bigger board is saved in several. */
export const MAX_VIEWS_PER_SAVE = 500;

/** True when the bill has had an update since the user last saw it. A bill never seen before is not "new". */
export function hasNewUpdate(updates: number | undefined, seen: number | undefined): boolean {
  return updates !== undefined && seen !== undefined && updates > seen;
}

/**
 * Bills whose starting point has to be recorded: those showing for the first
 * time, and those that now have fewer updates than were seen (the scraper
 * removed some), which would otherwise hide the next real one. A count of 0 is
 * skipped, since it can also mean the updates failed to load.
 */
export function viewsToStart(
  bills: ReadonlyArray<{ id: string; update_count?: number }>,
  seen: SeenUpdates,
): BillView[] {
  return bills.flatMap(({ id, update_count: updates }) =>
    updates && (seen[id] === undefined || updates < seen[id]) ? [{ billId: id, updates }] : [],
  );
}

/** Drops anything that isn't a bill id with a sensible count, and repeats of a bill (last one wins). */
export function cleanViews(raw: unknown, isId: (s: string) => boolean): BillView[] {
  if (!Array.isArray(raw)) return [];
  const byBill = new Map<string, BillView>();
  for (const view of raw.slice(0, MAX_VIEWS_PER_SAVE)) {
    const { billId, updates } = (view ?? {}) as Partial<BillView>;
    if (typeof billId !== 'string' || !isId(billId)) continue;
    if (!Number.isInteger(updates) || updates! < 0 || updates! > 100_000) continue;
    byBill.set(billId.toLowerCase(), { billId: billId.toLowerCase(), updates: updates! });
  }
  return [...byBill.values()];
}
