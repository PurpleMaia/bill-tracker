'use client';

import { forwardRef, useRef } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useSwipeToClose } from '@/hooks/use-swipe-to-close';
import { cn } from '@/lib/core/utils';

export const OVERLAY =
  'fixed inset-0 z-overlay bg-ink/70 data-[state=open]:animate-appear data-[state=closed]:animate-vanish motion-reduce:!animate-none';

/** The bar at the top of a sheet, on phones: tap it to close. */
export const SheetHandle = forwardRef<HTMLButtonElement>(function SheetHandle(_, ref) {
  return (
    <DialogPrimitive.Close
      ref={ref}
      aria-label="Close"
      className="absolute left-1/2 top-0 z-[1] flex h-7 w-24 -translate-x-1/2 items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:hidden"
    >
      <span className="h-1 w-10 rounded-full bg-ink/45" />
    </DialogPrimitive.Close>
  );
});

/** A plain `header` for SwipeSheet: the title, and on laptops the close button. */
export function SheetHeading({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 pb-1 pt-7 md:px-6 md:pt-4">
      <DialogPrimitive.Title className="min-w-0 truncate font-display text-xl font-extrabold leading-[26px] tracking-[-0.01em]">
        {children}
      </DialogPrimitive.Title>
      <DialogPrimitive.Close
        aria-label="Close"
        className="-mr-2.5 hidden h-10 w-10 shrink-0 items-center justify-center rounded-md hover:bg-ink/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:flex"
      >
        <X className="h-5 w-5" aria-hidden="true" />
      </DialogPrimitive.Close>
    </div>
  );
}

/**
 * The frame of bill details, Tags, Settings and Organization, and of the filters on phones. One size from the
 * first frame to the last, whatever is inside, and it only ever fades. On a phone it is a sheet that leaves a
 * strip of the page above it and closes with a downward swipe on its header, a
 * tap on the handle, or a tap on the page.
 */
export function SwipeSheet({
  open,
  onClose,
  locked = false,
  size = 'wide',
  label,
  header,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** Ignore every way of closing (while leaving for another page). */
  locked?: boolean;
  /** Laptops only: bill details need the width, settings don't. */
  size?: 'wide' | 'narrow';
  /** Names the dialog until `header` renders its title. */
  label?: string;
  /** The part a swipe can start on. */
  header: React.ReactNode;
  children: React.ReactNode;
}) {
  const { sheet, overlay, swipe } = useSwipeToClose(onClose, locked);
  const openedFrom = useRef<HTMLElement | null>(null);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => { if (!next && !locked) onClose(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay ref={overlay} className={OVERLAY} />
        <DialogPrimitive.Content
          ref={sheet}
          aria-describedby={undefined}
          // Start at the top of the dialog, not on whichever control comes first.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            openedFrom.current = document.activeElement as HTMLElement | null;
            sheet.current?.focus();
          }}
          // Radix only knows the way back for its own Trigger, which this has none of.
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            openedFrom.current?.focus({ preventScroll: true });
          }}
          className={cn(
            'fixed inset-x-0 bottom-0 top-10 z-overlay flex flex-col overflow-hidden rounded-t-[16px] bg-paper-raised text-ink shadow-lift focus:outline-none',
            'md:inset-0 md:m-auto md:rounded-xl',
            size === 'wide' ? 'md:h-[95vh] md:w-[min(1280px,calc(100vw-48px))]' : 'md:h-[min(720px,85vh)] md:w-[min(640px,calc(100vw-48px))]',
            'data-[state=open]:animate-appear data-[state=closed]:animate-vanish motion-reduce:!animate-none',
          )}
        >
          <div
            className="relative shrink-0 max-md:touch-none max-md:select-none"
            {...swipe}
          >
            {label && <DialogPrimitive.Title className="sr-only">{label}</DialogPrimitive.Title>}
            <SheetHandle />
            {header}
          </div>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
