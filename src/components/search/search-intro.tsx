'use client';

import Image from 'next/image';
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
    /* Salmon (--alaea) card: Find Bills' section colour (Take Action is
       Purple, Community Dark Blue), with the page icon beside the title. Text
       is full white: Salmon only holds 4.8:1, so no translucent white here.
       The white search box and suggestion pills stand out on it. */
    <div className="rounded-xl bg-alaea p-5 text-primary-foreground shadow-[0_1px_3px_hsl(var(--ink)/0.12)] sm:p-6">
      <div className="flex items-start gap-4 sm:gap-5">
        {/* Find Bills' page icon, white on the section's Salmon. Decorative. */}
        <Image
          src="/icons/pages/find-bills-white.png"
          alt=""
          width={336}
          height={361}
          priority
          className="h-14 w-auto shrink-0 sm:h-[88px]"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="text-xs font-semibold text-primary-foreground">
              Hawai&#699;i State Legislature{sessionLabel && <> &middot; {sessionLabel} {sessionYears.length > 1 ? 'sessions' : 'session'}</>}
            </p>
            <Link
              href="/guide"
              className="text-sm font-semibold text-primary-foreground underline decoration-primary-foreground/40 underline-offset-[3px] hover:decoration-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground/60"
            >
              New here? Read the quick guide
            </Link>
          </div>
          <h1 className="mt-1.5 font-display text-[26px] font-bold leading-[30px] tracking-[-0.025em] sm:text-[30px] sm:leading-[34px]">
            Search Hawai&#699;i legislation
          </h1>
          <p className="mt-1 max-w-xl text-sm text-primary-foreground">
            Find a bill by number, topic or any word in its text, then track it or speak up on it.
          </p>
        </div>
      </div>

      {/* The search input itself. */}
      <div className="mt-4">{children}</div>

      {showSuggestions && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-primary-foreground">Try</span>
          {SUGGESTIONS.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => onSuggestionClick(term)}
              className={cn(
                'inline-flex h-7 items-center rounded-full bg-card px-3 text-xs font-semibold text-alaea-700 transition-colors hover:bg-alaea-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground/60',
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
      <p className="mt-5 border-t border-primary-foreground/30 pt-3 text-xs text-primary-foreground">
        Made by{' '}
        <a
          href="https://www.foodpluspolicy.com/"
          target="_blank"
          rel="noreferrer"
          className="font-medium text-primary-foreground underline decoration-primary-foreground/30 underline-offset-2 hover:decoration-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground/60"
        >
          Hawai&#699;i Food+ Policy
          <NewTabHint />
        </a>{' '}
        &amp;{' '}
        <a
          href="https://www.purplemaia.org/"
          target="_blank"
          rel="noreferrer"
          className="font-medium text-primary-foreground underline decoration-primary-foreground/30 underline-offset-2 hover:decoration-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground/60"
        >
          Purple Mai&#699;a Foundation
          <NewTabHint />
        </a>
      </p>
    </div>
  );
}
