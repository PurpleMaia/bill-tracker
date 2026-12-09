'use client';

import Link from 'next/link';
import { NewTabHint } from '@/components/ui/new-tab-hint';
import { cn } from '@/lib/core/utils';

/**
 * Front-door hero for the search page.
 *
 * This page is the app's landing surface, so a first-time visitor arrives with no
 * idea what the corpus contains or what a useful query looks like. The search bar
 * lives inside this card (rather than above it) so the first thing a newcomer
 * reads explains what they're searching before they're asked to type; the
 * suggestion chips give them a one-click way in, since an empty box offers
 * nothing to act on.
 */
// A spread of the subjects bills most often cover (2025–26 titles: housing,
// education, health, UH, AI…), led by the food-system ones this tracker
// started from.
const SUGGESTIONS = [
  'agriculture',
  'water rights',
  'food security',
  'housing',
  'health care',
  'education',
  'university of hawaii',
  'artificial intelligence',
];

/** The only suggestions shown on phones, where the full set crowds the hero. */
const PHONE_SUGGESTIONS = new Set(['agriculture', 'water rights']);

interface SearchIntroProps {
  onSuggestionClick: (term: string) => void;
  /** The search input, rendered inside the card beneath the description. */
  children: React.ReactNode;
  /** Sessions covered by the corpus — passed in so this copy never goes stale. */
  sessionYears: number[];
  /**
   * Hides the suggestion chips once the user has typed a query. Filters and
   * year selections keep the chips visible — they're always a valid entry point.
   */
  showSuggestions: boolean;
}

export function SearchIntro({
  onSuggestionClick,
  children,
  sessionYears,
  showSuggestions,
}: SearchIntroProps) {
  const sessionLabel =
    sessionYears.length > 1
      ? `${Math.min(...sessionYears)}–${Math.max(...sessionYears)}`
      : String(sessionYears[0] ?? '');

  return (
    /* A plain white card with the page title set left like a headline, not a
       centred logo-over-tagline splash: the solid teal block read as a stock
       landing hero and echoed the header above it. */
    <div className="rounded-xl border bg-card p-5 shadow-[0_1px_2px_hsl(var(--ink)/0.08)] sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-xs font-semibold text-muted-foreground">
          Hawai&#699;i State Legislature{sessionLabel && <> &middot; {sessionLabel} {sessionYears.length > 1 ? 'sessions' : 'session'}</>}
        </p>
        <Link
          href="/guide"
          className="text-sm font-semibold text-primary underline decoration-primary/30 underline-offset-[3px] hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          New here? Read the quick guide
        </Link>
      </div>
      <h1 className="mt-1.5 font-display text-[26px] font-bold leading-[30px] tracking-[-0.025em] sm:text-[30px] sm:leading-[34px]">
        Search Hawai&#699;i legislation
      </h1>
      <p className="mt-1 max-w-xl text-sm text-muted-foreground">
        Find a bill by number, topic or any word in its text, then track it or speak up on it.
      </p>

      {/* The search input itself. */}
      <div className="mt-4">{children}</div>

      {showSuggestions && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-muted-foreground">Try</span>
          {SUGGESTIONS.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => onSuggestionClick(term)}
              className={cn(
                'inline-flex h-7 items-center rounded-full bg-secondary px-3 text-xs font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                // After the base so tailwind-merge keeps `hidden` on phones.
                !PHONE_SUGGESTIONS.has(term) && 'hidden sm:inline-flex',
              )}
            >
              {term}
            </button>
          ))}
        </div>
      )}

      {/* Build credit — relocated here from the header so the logo stays a clean
          link home. Quiet, at the foot of the card. */}
      <p className="mt-5 border-t pt-3 text-xs text-muted-foreground">
        Made by{' '}
        <a
          href="https://www.foodpluspolicy.com/"
          target="_blank"
          rel="noreferrer"
          className="font-medium text-foreground underline decoration-border underline-offset-2 hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Hawai&#699;i Food+ Policy
          <NewTabHint />
        </a>{' '}
        &amp;{' '}
        <a
          href="https://www.purplemaia.org/"
          target="_blank"
          rel="noreferrer"
          className="font-medium text-foreground underline decoration-border underline-offset-2 hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Purple Mai&#699;a Foundation
          <NewTabHint />
        </a>
      </p>
    </div>
  );
}
