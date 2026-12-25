'use client';

import Link from 'next/link';
import { NewTabHint } from '@/components/ui/new-tab-hint';
import { cn } from '@/lib/core/utils';

// The subjects bills most often cover, led by the food-system ones this
// tracker started from. An empty box offers a newcomer nothing to act on.
const SUGGESTIONS = ['agriculture', 'water rights', 'food security', 'housing'];

const PANEL_LINK =
  'font-semibold underline decoration-1 underline-offset-[3px] hover:decoration-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paper-raised rounded-sm';

interface SearchIntroProps {
  onSuggestionClick: (term: string) => void;
  /** The search input, rendered inside the panel beneath the sentence. */
  children: React.ReactNode;
  /** Suggestions step aside once something is typed; their space stays, so nothing moves. */
  showSuggestions: boolean;
}

/**
 * The green panel that opens Find Bills, for everyone. Olive Green is this
 * section's colour (Take Action is Dark Blue, Community Purple). Text is full
 * white: the olive only holds 5.0:1, so no translucent white here.
 */
export function SearchIntro({ onSuggestionClick, children, showSuggestions }: SearchIntroProps) {
  return (
    <div className="grid grid-cols-1 items-center gap-x-6 gap-y-4 rounded-xl bg-olive-deep p-6 text-paper-raised sm:grid-cols-[88px_minmax(0,1fr)]">
      {/* eslint-disable-next-line @next/next/no-img-element -- small static SVG */}
      <img
        src="/icons/pages/find-bills.svg"
        alt=""
        className="hidden h-[88px] w-[88px] rounded-md bg-paper-raised p-2 sm:block"
      />
      <div>
        <h1 className="font-display text-[28px] font-bold leading-[34px] tracking-[-0.02em]">Search Hawai&#699;i legislation</h1>
        <p className="text-sm">
          Find a bill, follow it, and speak up before the vote.{' '}
          <Link href="/guide" className={PANEL_LINK}>
            Read the quick guide
          </Link>
        </p>
      </div>
      <div className="sm:col-span-2">{children}</div>
      <p
        className={cn('flex flex-wrap gap-x-4 gap-y-1 text-sm sm:col-span-2', !showSuggestions && 'invisible')}
        aria-hidden={!showSuggestions || undefined}
      >
        <span>Try</span>
        {SUGGESTIONS.map((term) => (
          <button key={term} type="button" onClick={() => onSuggestionClick(term)} className={PANEL_LINK}>
            {term}
          </button>
        ))}
      </p>
    </div>
  );
}

const CREDIT_LINK = 'font-semibold text-ulu underline decoration-1 underline-offset-[3px] hover:decoration-2';

export function MadeBy() {
  return (
    <footer className="mt-8 text-sm">
      Made by{' '}
      <a href="https://www.foodpluspolicy.com/" target="_blank" rel="noreferrer" className={CREDIT_LINK}>
        Hawai&#699;i Food+ Policy
        <NewTabHint />
      </a>{' '}
      and{' '}
      <a href="https://www.purplemaia.org/" target="_blank" rel="noreferrer" className={CREDIT_LINK}>
        Purple Mai&#699;a Foundation
        <NewTabHint />
      </a>
    </footer>
  );
}
