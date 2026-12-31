/** Shared measurements of the public pages (/ and /learn). */

/** 1200px of content with 20px gutters on phones, 32px from 640px up. */
export const PAGE_WIDTH = 'mx-auto w-full max-w-[1240px] px-5 sm:max-w-[1264px] sm:px-8';

/** Words on the left, something to look at on the right; stacked below 960px. */
export const TWO_COLUMNS = 'grid grid-cols-1 gap-x-20 min-[960px]:grid-cols-2';

/** The large Franklin headline. Set the size where it is used. */
export const HEADLINE = 'text-balance font-display font-extrabold tracking-[-0.025em]';

/** Said beside the beta form on both pages. Update it each year. */
export const NEXT_SESSION = 'The 2027 session opens January\u00a020.';

/**
 * On phones each panel of the landing page fits one screen, so its animation is in
 * view with its words. PHONE_PANEL fills what is left under the 67px header.
 */
export const PHONE_PANEL = 'max-sm:flex max-sm:min-h-[calc(100svh-67px)] max-sm:flex-col max-sm:justify-center max-sm:py-6';
