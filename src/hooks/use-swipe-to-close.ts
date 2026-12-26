import { useRef } from 'react';

/** Let go past this far down and the sheet closes. */
const CLOSE_PX = 120;
/** A quicker flick closes it sooner (px per ms). */
const FLICK_SPEED = 0.6;
/** Movement before a touch counts as a drag rather than a tap. */
const SLOP_PX = 8;
const SETTLE = 'transform 150ms ease-out';

/**
 * Closes a bottom sheet with a downward swipe, on phones. Put the two refs on
 * the sheet and its overlay, and `swipe` on the part a swipe can start on (with
 * `max-md:touch-none`, or the browser scrolls instead).
 */
export function useSwipeToClose(onClose: () => void, locked = false) {
  const sheet = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; y: number; at: number; dy: number; speed: number; moved: boolean } | null>(null);
  const swallowClick = useRef(false);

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
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!still) place(sheet.current?.offsetHeight ?? 0, true);
    setTimeout(() => {
      onClose();
      // Some dialogs refuse to close while saving: bring the sheet back.
      setTimeout(() => { if (sheet.current?.dataset.state === 'open') place(0, true); }, 60);
    }, still ? 0 : 150);
  };

  return {
    sheet,
    overlay,
    swipe: {
      onPointerDown,
      onPointerMove,
      onPointerUp: onPointerEnd,
      onPointerCancel: onPointerEnd,
      onClickCapture: (e: React.MouseEvent) => {
        if (!swallowClick.current) return;
        e.preventDefault();
        e.stopPropagation();
      },
    },
  };
}
