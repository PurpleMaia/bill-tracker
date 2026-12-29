import { describe, it, expect } from 'vitest';
import {
  TOUR_STEPS,
  emphasisSegments,
  mobileNavHint,
  shouldAutoStartTour,
  tourStepPath,
  tutorialVideoSources,
} from '../tour/welcome-tour';

describe('shouldAutoStartTour', () => {
  it('starts on Find Bills for a first-time visitor', () => {
    expect(shouldAutoStartTour('/find-bills', false)).toBe(true);
  });
  it('does not start once the tour has been seen', () => {
    expect(shouldAutoStartTour('/find-bills', true)).toBe(false);
  });
  it('does not run on the public landing page', () => {
    expect(shouldAutoStartTour('/', false)).toBe(false);
  });
  it('does not interrupt deep links', () => {
    expect(shouldAutoStartTour('/tracker', false)).toBe(false);
    expect(shouldAutoStartTour('/take-action/testimony/drafts', false)).toBe(false);
    expect(shouldAutoStartTour('/guide', false)).toBe(false);
  });
});

describe('TOUR_STEPS', () => {
  it('has unique ids', () => {
    const ids = TOUR_STEPS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('opens with a centered welcome step', () => {
    expect(TOUR_STEPS[0].target).toBeUndefined();
  });
  it('keeps the tour short', () => {
    expect(TOUR_STEPS.length).toBeLessThanOrEqual(7);
  });
});

describe('tutorialVideoSources', () => {
  it('offers mp4 first, then webm, under /tutorial', () => {
    expect(tutorialVideoSources('discover')).toEqual([
      { src: '/tutorial/discover.mp4', type: 'video/mp4' },
      { src: '/tutorial/discover.webm', type: 'video/webm' },
    ]);
  });
});

describe('tourStepPath', () => {
  const step = (id: string) => TOUR_STEPS.find((s) => s.id === id)!;

  it('walks to the page a step describes', () => {
    expect(tourStepPath(step('your-bills'), '/find-bills')).toBe('/tracker');
    expect(tourStepPath(step('discover'), '/tracker')).toBe('/find-bills');
    expect(tourStepPath(step('boards'), '/take-action')).toBe('/community');
  });
  it('stays put when already on that page or a sub-page', () => {
    expect(tourStepPath(step('your-bills'), '/tracker')).toBeNull();
    expect(tourStepPath(step('boards'), '/community/following')).toBeNull();
    expect(tourStepPath(step('discover'), '/find-bills')).toBeNull();
  });
  it('does not treat a shared prefix as the same page', () => {
    expect(tourStepPath({ id: 'x', title: '', body: '', target: '/bill' }, '/bills')).toBe('/bill');
  });
  it('leaves the centered welcome step where it is', () => {
    expect(tourStepPath(step('welcome'), '/guide')).toBeNull();
  });
});

describe('mobileNavHint', () => {
  it('names the menu item for a step with a page', () => {
    const step = TOUR_STEPS.find((s) => s.target === '/tracker')!;
    expect(mobileNavHint(step)).toBe('On your phone, tap the ☰ menu at the top left, then Your Tracker.');
  });
  it('gives a general pointer for a step without a page', () => {
    const step = TOUR_STEPS.find((s) => !s.target)!;
    expect(mobileNavHint(step)).toContain('☰ menu');
  });
});

describe('sub-nav hints', () => {
  it('explains the header tabs on every page that has them', () => {
    const withTabs = TOUR_STEPS.filter((s) => s.subnav).map((s) => s.target);
    expect(withTabs).toEqual(['/tracker', '/take-action', '/community']);
  });
});

describe('emphasisSegments', () => {
  it('bolds the text between double asterisks', () => {
    expect(emphasisSegments('Switch between **Browse** and **Following**.')).toEqual([
      { text: 'Switch between ', strong: false },
      { text: 'Browse', strong: true },
      { text: ' and ', strong: false },
      { text: 'Following', strong: true },
      { text: '.', strong: false },
    ]);
  });

  it('returns plain text unchanged', () => {
    expect(emphasisSegments('No tabs here.')).toEqual([{ text: 'No tabs here.', strong: false }]);
  });
});
