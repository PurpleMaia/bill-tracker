'use client';

import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LoginLink } from '@/components/auth/login-link';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useBills } from '@/hooks/contexts/bills-context';
import { useToast } from '@/hooks/use-toast';
import { useViewOnBoard } from '@/hooks/use-view-on-board';
import { ToastAction } from '@/components/ui/toast';
import { data } from '@/lib/data-client';
import { cn } from '@/lib/core/utils';

interface TrackButtonProps {
  billId: string;
  billNumber: string;
  /**
   * Seeds the tracked state so a bill the user already tracks shows "Tracked"
   * on mount, rather than only after a click. Comes from BillSearchResult.
   * is_tracked (resolved server-side); defaults to false for logged-out search.
   */
  initialTracked?: boolean;
  /** Wording before the bill is tracked, e.g. "Track this bill". */
  label?: string;
  /** Filled, for the first step of What to do. */
  variant?: 'outline' | 'act';
  /** 32px beside a card or step, 40px on its own. */
  size?: 'xs' | 'default';
  /** Extra classes, merged last. */
  className?: string;
}

/**
 * Tracks a bill to the user's active org board. For logged-out visitors the
 * same button links to /login, which returns them to these search results.
 */
export function TrackButton({
  billId,
  billNumber,
  initialTracked = false,
  label = 'Track',
  variant = 'outline',
  size = 'xs',
  className,
}: TrackButtonProps) {
  const { user, activeTenant } = useAuth();
  const { toast } = useToast();
  const { refreshBills } = useBills();
  const queryClient = useQueryClient();
  const viewOnBoard = useViewOnBoard();
  const [isTracking, setIsTracking] = useState(false);
  const [isTracked, setIsTracked] = useState(initialTracked);
  // The button becomes plain text once tracked; keep keyboard focus on it.
  const trackedRef = useRef<HTMLSpanElement>(null);
  const justTracked = useRef(false);
  useEffect(() => {
    if (!isTracked || !justTracked.current) return;
    justTracked.current = false;
    trackedRef.current?.focus();
  }, [isTracked]);

  // A card can outlive a refetch that changes is_tracked after mount: login or
  // org switch (-> true), or the bill being removed on the board (-> false).
  // Follow it both ways. This only fires when the prop changes, so a local
  // optimistic track is not walked back before its own invalidation refetches.
  useEffect(() => {
    setIsTracked(initialTracked);
  }, [initialTracked]);

  // One width for both states, so a card never reflows when a bill is tracked.
  const box = cn(size === 'xs' ? 'px-3 text-sm' : 'px-4', label === 'Track' && 'min-w-[88px]', className);

  if (!user) {
    return (
      <Button asChild size={size} variant={variant} className={box}>
        <LoginLink aria-label={`Track ${billNumber}`}>
          <Plus aria-hidden="true" />
          {label}
        </LoginLink>
      </Button>
    );
  }

  const handleTrack = async () => {
    setIsTracking(true);
    try {
      const result = await data.bills.trackBillById({
        billId,
        tenantId: activeTenant?.tenantId,
      });
      justTracked.current = true;
      setIsTracked(true);
      // The cached search pages still hold is_tracked:false for this bill, so a
      // "Not tracked" list would keep showing it and a second button (e.g. the
      // dialog's) would still read Track. Invalidate the search cache so every
      // instance re-derives from a fresh is_tracked.
      queryClient.invalidateQueries({ queryKey: ['bills', 'search'] });
      // A tracked bill is excluded from recommendations, so drop it from that row.
      queryClient.invalidateQueries({ queryKey: ['recommendations'] });
      // The board ("Your Bills") reads from BillsProvider, a separate app-level
      // context that this React Query key does not touch — so without this the
      // board stays stale until a full reload. BillsProvider is mounted once at
      // the root layout, so refreshing here refetches the same state the board
      // renders, and the newly tracked bill shows up when the user navigates to
      // it. Fire-and-forget: the search UI already reflects the track locally.
      void refreshBills();
      toast({
        title: result.tracked ? `${billNumber} tracked` : `${billNumber} was already tracked`,
        description: result.tracked
          ? activeTenant
            ? `Added to ${activeTenant.name}'s board.`
            : 'Added to your bills.'
          : undefined,
        // Either way the bill is on the board now — offer to jump to it.
        action: (
          <ToastAction altText={`View ${billNumber} on your board`} onClick={() => viewOnBoard(billId)}>
            View on board
          </ToastAction>
        ),
      });
    } catch (error) {
      toast({
        title: 'Could not track bill',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsTracking(false);
    }
  };

  if (isTracked) {
    return (
      <span
        ref={trackedRef}
        tabIndex={-1}
        aria-label={`${billNumber} is tracked`}
        className={cn(
          'inline-flex items-center justify-end gap-1.5 whitespace-nowrap text-sm font-semibold text-ulu focus:outline-none',
          size === 'xs' ? 'h-8' : 'h-10',
          label === 'Track' && 'min-w-[88px]',
          className,
        )}
      >
        <Check className="h-4 w-4" aria-hidden="true" />
        Tracked
      </span>
    );
  }

  return (
    <Button
      size={size}
      variant={variant}
      onClick={handleTrack}
      disabled={isTracking}
      aria-label={label === 'Track' ? `Track ${billNumber}` : undefined}
      className={box}
    >
      <Plus aria-hidden="true" />
      {label}
    </Button>
  );
}
