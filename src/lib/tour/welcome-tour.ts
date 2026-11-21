/**
 * First-visit welcome tour — pure data and rules. The DOM side (spotlight,
 * positioning, persistence) lives in components/tour/welcome-tour.tsx.
 */

/** localStorage flag. Bump the suffix to re-show the tour after a big redesign. */
export const TOUR_STORAGE_KEY = 'billtracker:welcome-tour-v1';

/** Window event that (re)starts the tour from anywhere, e.g. the Guide page. */
export const TOUR_START_EVENT = 'billtracker:start-tour';

/**
 * Window event fired whenever the tour opens, whether it auto-started or was
 * replayed. (TOUR_START_EVENT is a request to start; this reports that it did.)
 */
export const TOUR_OPEN_EVENT = 'billtracker:tour-open';

/** Window event fired when the tour closes (finished or skipped). */
export const TOUR_END_EVENT = 'billtracker:end-tour';

/** Whether the tour was already finished/skipped. Storage blocked counts as seen. */
export function hasSeenTour(): boolean {
  try {
    return localStorage.getItem(TOUR_STORAGE_KEY) !== null;
  } catch {
    // Storage blocked: treat as seen so we never nag on every page load.
    return true;
  }
}

/**
 * data-tour value on the mobile hamburger button. On phones the nav links live
 * inside the closed drawer, so the tour spotlights this button instead.
 */
export const MENU_TOUR_TARGET = 'nav-menu';

/**
 * Extra line shown under a step when the tour is pointing at the hamburger
 * (phones), telling the user how to reach that page themselves.
 */
export function mobileNavHint(step: TourStep): string {
  return step.target
    ? `On your phone, tap the ☰ menu at the top left, then ${step.title}.`
    : 'On your phone, tap the ☰ menu at the top left to move between pages.';
}

export interface TourStep {
  id: string;
  title: string;
  body: string;
  /** NAV_ITEMS href to spotlight. Omitted = centered card with no spotlight. */
  target?: string;
  /**
   * What the page's header sub-nav tabs do. When the tabs are on screen they
   * are spotlighted alongside the nav item and this line is shown. Wrap tab
   * names in **double asterisks** to bold them (see emphasisSegments).
   */
  subnav?: string;
}

export interface TextSegment {
  text: string;
  strong: boolean;
}

/** Splits text on **double-asterisk** markers into plain and bold runs. */
export function emphasisSegments(text: string): TextSegment[] {
  return text
    .split(/\*\*(.+?)\*\*/)
    .map((part, i) => ({ text: part, strong: i % 2 === 1 }))
    .filter((seg) => seg.text !== '');
}

/** data-tour value on the header's sub-nav slot (see components/main/header.tsx). */
export const SUBNAV_TOUR_TARGET = 'subnav';

export const TOUR_STEPS: readonly TourStep[] = [
  {
    id: 'welcome',
    title: 'Welcome to the Hawaiʻi Bill Tracker',
    body: 'Follow the bills that matter to you and speak up on them. This 30-second tour shows you around.',
  },
  {
    id: 'discover',
    target: '/find-bills',
    title: 'Find Bills',
    body: 'Search every bill by number, title, or topic. Use the filters to narrow results, then press Track on the ones you care about.',
  },
  {
    id: 'your-bills',
    target: '/tracker',
    subnav: 'Use the tabs at the top to switch between the **Kanban**, **Spreadsheet**, and **Calendar** views.',
    title: 'Your Tracker',
    body: 'Bills you track show up here, on your organization’s board. See them as a Kanban board, a spreadsheet, or a calendar of key dates.',
  },
  {
    // id kept as 'testimonies': it names the tutorial video file.
    id: 'testimonies',
    target: '/take-action',
    subnav: 'Use the tabs at the top to switch between **Testimony** and **Contact Legislators**.',
    title: 'Take Action',
    body: 'Speak up on your bills. Write testimony and submit it yourself on the Capitol website, or contact the legislators who can act on a bill. Your testimony and the legislators you have contacted are tracked here.',
  },
  {
    id: 'boards',
    target: '/community',
    subnav: 'Use the tabs at the top to switch between **Browse** (every public board) and **Following** (the ones you follow).',
    title: 'Community',
    body: 'See what other organizations are tracking: open any public board (view only) and follow the ones you care about.',
  },
];

/**
 * The page a step walks the user to, so the tour shows each feature in place:
 * a step's target doubles as its page. Null when the step has no page or the
 * user is already on it (including a sub-page, or '/' for Discover), so we
 * never navigate needlessly.
 */
export function tourStepPath(step: TourStep, pathname: string): string | null {
  const page = step.target;
  if (!page) return null;
  const onPage =
    pathname === page ||
    pathname.startsWith(`${page}/`) ||
    (page === '/find-bills' && pathname === '/');
  return onPage ? null : page;
}

/** Paths that count as "initial landing" for auto-starting the tour. */
const LANDING_PATHS: ReadonlySet<string> = new Set(['/', '/find-bills']);

/** Auto-start only on the landing pages, and only if the user hasn't finished or skipped it. */
export function shouldAutoStartTour(pathname: string, seen: boolean): boolean {
  return !seen && LANDING_PATHS.has(pathname);
}

/**
 * Optional short screen recordings, one per tour step, served from
 * public/tutorial/<step id>.mp4 (and .webm). A step whose file is missing simply
 * shows no video. Expected files: discover, your-bills, testimonies, boards.
 */
export const TUTORIAL_VIDEO_DIR = '/tutorial';

export interface TutorialVideoSource {
  src: string;
  type: string;
}

/** Sources to offer the browser for a step's clip, preferred format first. */
export function tutorialVideoSources(name: string): TutorialVideoSource[] {
  return [
    { src: `${TUTORIAL_VIDEO_DIR}/${name}.mp4`, type: 'video/mp4' },
    { src: `${TUTORIAL_VIDEO_DIR}/${name}.webm`, type: 'video/webm' },
  ];
}
