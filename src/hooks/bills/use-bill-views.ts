import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { Bill } from '@/types/legislation';
import { data } from '@/lib/data-client';
import { MAX_VIEWS_PER_SAVE, viewsToStart, type BillView, type SeenUpdates } from '@/lib/bills/bill-views';

/** Best effort: a missed save only means a "New" mark shows again. */
function save(views: BillView[]) {
  for (let i = 0; i < views.length; i += MAX_VIEWS_PER_SAVE) {
    data.billViews.save(views.slice(i, i + MAX_VIEWS_PER_SAVE)).catch((error) => {
      console.warn('Could not save seen bills:', error);
    });
  }
}

const withViews = (seen: SeenUpdates, views: BillView[]): SeenUpdates => ({
  ...seen,
  ...Object.fromEntries(views.map((v) => [v.billId, v.updates])),
});

/**
 * What the signed-in user has seen of each bill, for the "New" mark on cards.
 * The first time a bill shows on their board its updates so far count as seen,
 * so only what happens afterwards is marked. Opening the bill clears the mark.
 */
export function useBillViews({
  userId,
  bills,
  setBills,
}: {
  userId: string | undefined;
  bills: Bill[];
  setBills: Dispatch<SetStateAction<Bill[]>>;
}) {
  // Kept with its owner, so one account's record never applies to the next.
  const [record, setRecord] = useState<{ userId: string; seen: SeenUpdates } | null>(null);
  const seen = record && record.userId === userId ? record.seen : null;
  // Bills opened before the record arrived (a bill link), so it can't undo them.
  const openedEarly = useRef<BillView[]>([]);

  useEffect(() => {
    openedEarly.current = [];
    if (!userId) return;
    let cancelled = false;
    data.billViews
      .list()
      .then((loaded) => {
        if (!cancelled && loaded) setRecord({ userId, seen: withViews(loaded, openedEarly.current) });
      })
      .catch((error) => console.warn('Could not load seen bills:', error));
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (!seen) return;
    const views = viewsToStart(bills, seen);
    if (views.length === 0) return;
    setRecord((prev) => prev && { ...prev, seen: withViews(prev.seen, views) });
    save(views);
  }, [bills, seen]);

  /** The user opened the bill and has seen this many updates. */
  const markBillSeen = useCallback(
    (billId: string, updates: number) => {
      if (!userId || updates === 0) return;
      const views = [{ billId, updates }];
      openedEarly.current.push(...views);
      setRecord((prev) => prev && { ...prev, seen: withViews(prev.seen, views) });
      // The bill may have moved since the board loaded: keep the two counts equal.
      setBills((prev) =>
        prev.some((b) => b.id === billId && b.update_count !== updates)
          ? prev.map((b) => (b.id === billId ? { ...b, update_count: updates } : b))
          : prev,
      );
      save(views);
    },
    [userId, setBills],
  );

  return { seenUpdates: seen, markBillSeen };
}
