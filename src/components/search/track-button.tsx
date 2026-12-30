'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LoginLink } from '@/components/auth/login-link';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useTrackBill } from '@/hooks/use-track-bill';
import { trackTarget } from '@/lib/bills/track-target';
import type { Bill, BillSearchResult } from '@/types/legislation';
import { cn } from '@/lib/core/utils';

interface TrackButtonProps {
  billId: string;
  billNumber: string;
  /** The bill itself, when it is at hand: the message then says what to do next. */
  bill?: Bill | BillSearchResult;
  /**
   * Seeds the tracked state so a bill the user already tracks shows "Tracked"
   * on mount, rather than only after a click. Comes from BillSearchResult.
   * is_tracked (resolved server-side); defaults to false for logged-out search.
   */
  initialTracked?: boolean;
  /** Wording before the bill is tracked, e.g. "Track this bill". */
  label?: string;
  /** Wording once it is. */
  trackedLabel?: string;
  /** Salmon, for the first step of What to do. */
  variant?: 'outline' | 'act' | 'act-outline';
  /** 32px beside a card or step, 40px on its own. */
  size?: 'xs' | 'default';
  /** Extra classes, merged last. */
  className?: string;
}

/**
 * Tracks a bill to the user's active org board. For logged-out visitors the
 * same button links to /login, which tracks it and returns them here.
 */
export function TrackButton({
  billId,
  billNumber,
  bill,
  initialTracked = false,
  label = 'Track',
  trackedLabel = 'Tracked',
  variant = 'outline',
  size = 'xs',
  className,
}: TrackButtonProps) {
  const { user } = useAuth();
  const trackBill = useTrackBill();
  const target = bill ? trackTarget(bill) : { id: billId, bill_number: billNumber };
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
        <LoginLink intent={{ kind: 'track', bill: target }} aria-label={`Track ${billNumber}`}>
          <Plus aria-hidden="true" />
          {label}
        </LoginLink>
      </Button>
    );
  }

  const handleTrack = async () => {
    setIsTracking(true);
    if (await trackBill(target)) {
      justTracked.current = true;
      setIsTracked(true);
    }
    setIsTracking(false);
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
        {trackedLabel}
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
