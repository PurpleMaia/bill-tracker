import { describe, it, expect } from 'vitest';
import {
  PAGE_TOURS,
  featuredOrgIndex,
  isFeaturedOrg,
  onStepPage,
  pageTourForPath,
} from '../tour/page-tours';
import { CONTACT_HREF, TESTIMONY_HREF, TESTIMONY_DRAFTS_HREF } from '../take-action/routes';

describe('pageTourForPath', () => {
  it('offers each page its own tour', () => {
    expect(pageTourForPath('/tracker')?.id).toBe('tracker');
    expect(pageTourForPath(TESTIMONY_HREF)?.id).toBe('take-action');
    expect(pageTourForPath(TESTIMONY_DRAFTS_HREF)?.id).toBe('take-action');
    expect(pageTourForPath(CONTACT_HREF)?.id).toBe('take-action');
    expect(pageTourForPath('/community')?.id).toBe('community');
  });
  it('offers none on other pages, including org boards', () => {
    expect(pageTourForPath('/')).toBeNull();
    expect(pageTourForPath('/find-bills')).toBeNull();
    expect(pageTourForPath('/community/following')).toBeNull();
    expect(pageTourForPath('/community/food-plus')).toBeNull();
  });
});

describe('PAGE_TOURS', () => {
  it('keeps every tour short', () => {
    for (const tour of PAGE_TOURS) expect(tour.steps.length).toBeLessThanOrEqual(3);
  });
  it('waits for a target the tour actually spotlights', () => {
    for (const tour of PAGE_TOURS) {
      expect(tour.steps.map((s) => s.target)).toContain(tour.readyTarget);
    }
  });
  it('uses a distinct storage key per tour', () => {
    const keys = PAGE_TOURS.map((t) => t.storageKey);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it('walks Take Action from Testimony to Contact Legislators', () => {
    const tour = pageTourForPath(TESTIMONY_HREF)!;
    expect(tour.steps.map((s) => s.path)).toEqual([TESTIMONY_HREF, CONTACT_HREF]);
  });
});

describe('onStepPage', () => {
  it('matches the step page exactly', () => {
    const step = { target: 'contact-pills' as const, title: '', body: '', path: CONTACT_HREF };
    expect(onStepPage(step, CONTACT_HREF)).toBe(true);
    expect(onStepPage(step, TESTIMONY_HREF)).toBe(false);
  });
  it('treats a step without a path as on any page', () => {
    expect(onStepPage({ target: 'board-columns', title: '', body: '' }, '/tracker')).toBe(true);
  });
});

describe('isFeaturedOrg / featuredOrgIndex', () => {
  it('recognizes Food+ by name', () => {
    expect(isFeaturedOrg('Hawaiʻi Food+ Policy')).toBe(true);
    expect(isFeaturedOrg('Food Plus')).toBe(true);
    expect(isFeaturedOrg('Hawaii Foodbank')).toBe(false);
  });
  it('points at Food+ wherever it sits in the list', () => {
    expect(featuredOrgIndex(['Kokua Kalihi', 'Hawaiʻi Food+ Policy'])).toBe(1);
  });
  it('falls back to the first org, or none for an empty list', () => {
    expect(featuredOrgIndex(['Kokua Kalihi', 'Blue Zones'])).toBe(0);
    expect(featuredOrgIndex([])).toBe(-1);
  });
});
