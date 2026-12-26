'use client';

import { useRef } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { cn } from '@/lib/core/utils';

/** Let go past this far down and the sheet closes. */
const CLOSE_PX = 120;
/** A quicker flick closes it sooner (px per ms). */
const FLICK_SPEED = 0.6;
/** Movement before a touch counts as a drag rather than a tap. */
const SLOP_PX = 8;
const SETTLE = 'transform 150ms ease-out';

const OVERLAY =
  'fixed inset-0 z-overlay bg-ink/70 data-[state=open]:animate-appear data-[state=closed]:animate-vanish motion-reduce:!animate-none';

/**
 * The frame of bill details and of the Tags dialog, and of the filters on phones. One size from the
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
  const sheet = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; y: number; at: number; dy: number; speed: number; moved: boolean } | null>(null);
  const swallowClick = useRef(false);
  const openedFrom = useRef<HTMLElement | null>(null);

  const place = (dy: number, settle = false) => {
    if (!sheet.current || !overlay.current) return;
    sheet.current.style.transition = settle ? SETTLE : 'none';
    sheet.current.style.transform = dy > 0 ? `translateY(${dy}px)` : '';
    overlay.current.style.transition = settle ? 'opacity 150ms ease-out' : 'none';
    overlay.current.style.opacity = dy > 0 ? String(Math.max(0, 1 - dy / sheet.current.offsetHeight)) : '';
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Dialogs opened from the header bubble here through React; they are not in it.
    if (e.pointerType === 'mouse' || !e.currentTarget.contains(e.target as Node)) return;
    if (window.matchMedia('(min-width: 768px)').matches) return;
    drag.current = { id: e.pointerId, y: e.clientY, at: e.timeStamp, dy: 0, speed: 0, moved: false };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dy = e.clientY - d.y;
    if (!d.moved) {
      if (dy < SLOP_PX) return;
      d.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const dt = e.timeStamp - d.at;
    if (dt > 0) d.speed = (dy - d.dy) / dt;
    d.dy = dy;
    d.at = e.timeStamp;
    place(dy);
  };

  const onPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    // The browser may still send a click for this touch; it was a swipe.
    swallowClick.current = true;
    setTimeout(() => { swallowClick.current = false; }, 0);
    const held = e.timeStamp - d.at > 100;
    const close = e.type === 'pointerup' && !locked && (d.dy > CLOSE_PX || (!held && d.speed > FLICK_SPEED));
    if (!close) return place(0, true);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return onClose();
    place(sheet.current?.offsetHeight ?? 0, true);
    setTimeout(onClose, 150);
  };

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
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
            onClickCapture={(e) => {
              if (!swallowClick.current) return;
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            {label && <DialogPrimitive.Title className="sr-only">{label}</DialogPrimitive.Title>}
            <DialogPrimitive.Close
              aria-label="Close"
              className="absolute left-1/2 top-0 z-[1] flex h-7 w-24 -translate-x-1/2 items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:hidden"
            >
              <span className="h-1 w-10 rounded-full bg-ink/45" />
            </DialogPrimitive.Close>
            {header}
          </div>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
