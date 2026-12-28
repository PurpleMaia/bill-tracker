'use client';

import { useMemo } from 'react';
import { useBills } from '@/hooks/contexts/bills-context';
import { useTestimonies } from '@/hooks/use-testimonies';
import { buildTestimonyProspects } from '@/lib/testimony/testimony-prospects';
import { buildHearingHighlights } from '@/lib/testimony/hearing-highlights';

/**
 * The Testimony tab's bill lists, from the board's bills (same list and scope
 * as Contact legislators: My Bills / All Bills, active org) and the user's
 * testimonies: `prospects` (To write) and `hearings` (upcoming hearings still
 * open to the public). `needsTestimony` counts the hearings with no testimony
 * submitted by them or, unless they have begun their own, a teammate — the
 * Testimony tab's badge. `ready` is false until both have loaded.
 */
export function useTestimonyOpportunities(now: Date) {
  const { bills, loadingBills, teamTestimony } = useBills();
  const testimonies = useTestimonies();
  const items = testimonies.items;

  const { prospects, hearings } = useMemo(
    () => ({
      prospects: buildTestimonyProspects(bills, items ?? [], now),
      hearings: buildHearingHighlights(bills, items ?? [], now),
    }),
    [bills, items, now],
  );

  return {
    prospects,
    hearings,
    needsTestimony: hearings.filter((h) => (h.testimony ? !h.testimony.submitted : !teamTestimony[h.billId]?.submittedBy.length)).length,
    ready: items !== null && !loadingBills,
    testimonies,
  };
}
