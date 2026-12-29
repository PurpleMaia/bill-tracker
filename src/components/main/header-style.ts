/**
 * What the member header (header.tsx) and the signed-out one (landing/site-header.tsx)
 * must share, so the bar doesn't change under people as they log in.
 */
export const HEADER_BAR =
  'sticky top-0 z-chrome border-b-[3px] border-olive bg-primary px-3 py-3 text-white shadow-[0_1px_3px_hsl(var(--ink)/0.12)] md:px-8 md:py-4';

/** A page link in the bar. */
export const HEADER_LINK =
  'whitespace-nowrap rounded-sm text-white underline-offset-8 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';
export const HEADER_LINK_CURRENT = 'font-semibold underline decoration-olive decoration-[3px]';
export const HEADER_LINK_IDLE = 'hover:underline hover:decoration-white/60 hover:decoration-2';
