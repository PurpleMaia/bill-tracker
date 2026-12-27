'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { SheetHeading, SwipeSheet } from '@/components/ui/swipe-sheet';

interface BillInfoButtonProps {
  /** The bill reference panel shown in the sheet. */
  panel: React.ReactNode;
  className?: string;
}

/** Phones only: opens the bill reference panel as a bottom sheet. Sits in the page's bottom bar. */
export function BillInfoButton({ panel, className }: BillInfoButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="outline" aria-haspopup="dialog" onClick={() => setOpen(true)} className={className} data-flow-tour="reference">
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
