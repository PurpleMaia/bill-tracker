'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { SheetHeading, SwipeSheet } from '@/components/ui/swipe-sheet';
import { cn } from '@/lib/core/utils';
import { Info } from 'lucide-react';

interface BillInfoFabProps {
  /** The bill reference panel shown in the sheet. */
  panel: React.ReactNode;
  /** Extra classes, e.g. to lift the button above a bottom bar. */
  className?: string;
}

/**
 * Mobile-only: a floating "Bill info" button in the bottom-left corner that
 * opens the bill reference panel as a bottom sheet, so it doesn't take a row at the
 * top of the page.
 */
export function BillInfoFab({ panel, className }: BillInfoFabProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* Light teal, not the primary deep teal, so the floating helper doesn't
          compete with the page's own primary buttons. Hover darkens rather than
          using secondary/80, which would turn translucent over content. */}
      <Button
        size="sm"
        variant="secondary"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={cn(
          'fixed bottom-4 left-4 z-fab h-10 rounded-full border border-primary/20 px-4 shadow-lg hover:bg-secondary hover:brightness-95',
          className,
        )}
        data-flow-tour="reference"
      >
        <Info className="mr-1.5 h-4 w-4" />
        Bill info
      </Button>
      <SwipeSheet
        open={open}
        onClose={() => setOpen(false)}
        size="narrow"
        header={<div className="border-b border-rule pb-2"><SheetHeading>Bill info</SheetHeading></div>}
      >
        <div className="min-h-0 flex-1">{panel}</div>
      </SwipeSheet>
    </>
  );
}
