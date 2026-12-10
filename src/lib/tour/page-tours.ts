/**
 * Opt-in page tours — short spotlight walk-throughs of the Tracker, Take
 * Action, and Community pages. On a first visit a small chip offers the tour;
 * nothing opens unless the user asks. Pure data and rules; the chip and
 * spotlight UI live in components/tour/page-tours.tsx.
 *
 * Each page element a step points at is marked data-page-tour="<target>". A
 * step whose target doesn't show up (an empty state, a desktop-only control on
 * a phone) is skipped.
 */

import { CONTACT_HREF, TESTIMONY_HREF, isTakeActionPath } from '@/lib/take-action/routes';

export type PageTourTarget =
  | 'board-columns'
  | 'column-info'
  | 'phase-jump'
  | 'testimony-pills'
  | 'contact-pills'
  | 'featured-org'
  | 'featured-follow';

export interface PageTourStep {
  target: PageTourTarget;
  title: string;
  /** Wrap names in **double asterisks** to bold them (see emphasisSegments). */
  body: string;
  /** Page the step is shown on; the tour navigates there first. Omitted = wherever the tour is. */
  path?: string;
}

export type PageTourId = 'tracker' | 'take-action' | 'community';

export interface PageTour {
  id: PageTourId;
  /**
   * localStorage flag, set once the tour is taken or its invitation dismissed,
   * so the invitation shows on the first visit only. Bump to re-offer.
   */
  storageKey: string;
  /**
   * The invitation shows only once this target is on screen, so a login wall,
   * a loading skeleton, or another view (admin, spreadsheet) doesn't use it up.
   */
  readyTarget: PageTourTarget;
  steps: readonly PageTourStep[];
}

/*
 * Kept to the few things people miss on their own. The sub-nav tabs are left
 * out on purpose: the welcome tour already explains them.
 */

const TRACKER_TOUR: PageTour = {
  id: 'tracker',
  storageKey: 'billtracker:page-tour-tracker-v1',
  readyTarget: 'column-info',
  steps: [
    {
      target: 'board-columns',
      title: 'Scroll for more stages',
      body: 'Each column is a stage in the session, from introduction to the Governor. Scroll sideways to see the rest (on a phone, swipe; the dots below show where you are).',
    },
    {
      target: 'column-info',
      title: 'What each stage means',
      body: 'Press the **?** on any column to see where that stage sits in the legislative cycle.',
    },
    {
      target: 'phase-jump',
      title: 'Jump to a phase',
      body: 'Skip straight to **Introduced**, **Crossover**, **Conference**, or **Governor** instead of scrolling.',
    },
  ],
};

const TAKE_ACTION_TOUR: PageTour = {
  id: 'take-action',
  storageKey: 'billtracker:page-tour-take-action-v1',
  readyTarget: 'testimony-pills',
  steps: [
    {
      target: 'testimony-pills',
      path: TESTIMONY_HREF,
      title: 'Your testimonies',
      body: '**Hearings** shows upcoming hearings and the time left to testify. **To write** lists every bill on your board you can draft for — pick one to start. Switch to your **Drafts**, or to what you’ve **Submitted**.',
    },
    {
      target: 'contact-pills',
      path: CONTACT_HREF,
      title: 'Contact Legislators',
      body: 'This tab lists bills where a call or email can help now. Switch to **Contacted** to see the legislators you’ve already reached.',
    },
  ],
};

const COMMUNITY_TOUR: PageTour = {
  id: 'community',
  storageKey: 'billtracker:page-tour-community-v1',
  readyTarget: 'featured-org',
  steps: [
    {
      target: 'featured-org',
      title: 'Open an organization’s board',
      body: 'Press a card to see the bills that organization tracks (view only). Try this one first.',
    },
    {
      target: 'featured-follow',
      title: 'Follow it',
      body: 'Follow an organization and its board shows up under **Following**, so you can check in on it anytime.',
    },
  ],
};

export const PAGE_TOURS: readonly PageTour[] = [TRACKER_TOUR, TAKE_ACTION_TOUR, COMMUNITY_TOUR];

/** The tour for a page, or null. Org boards (/community/<slug>) and sub-pages get none. */
export function pageTourForPath(pathname: string): PageTour | null {
  if (pathname === '/tracker') return TRACKER_TOUR;
  if (isTakeActionPath(pathname)) return TAKE_ACTION_TOUR;
  if (pathname === '/community') return COMMUNITY_TOUR;
  return null;
}

/** Whether a step's page is the current one. Steps without a path go anywhere. */
export function onStepPage(step: PageTourStep, pathname: string): boolean {
  return !step.path || pathname === step.path;
}

/** Whether an organization is the one the Community tour points at first: Food+. */
export function isFeaturedOrg(name: string): boolean {
  return /food\s*(\+|plus)/i.test(name);
}

/** The org the Community tour spotlights: Food+ if it's listed, else the first one. */
export function featuredOrgIndex(names: readonly string[]): number {
  if (names.length === 0) return -1;
  const i = names.findIndex(isFeaturedOrg);
  return i === -1 ? 0 : i;
}
