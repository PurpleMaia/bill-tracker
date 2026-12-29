'use client';

import Link from 'next/link';
import { NewTabHint } from '@/components/ui/new-tab-hint';
import { useAuth } from '@/hooks/contexts/auth-context';
import { cn } from '@/lib/core/utils';

// The subjects bills most often cover, food-system ones
// included. An empty box offers a newcomer nothing to act on. Phones leave out
// the last, so the rest fit on one line.
const SUGGESTIONS = ['housing', 'water rights', 'food security', 'agriculture'];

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
  const { user } = useAuth();
  return (
    <div className="grid grid-cols-[56px_minmax(0,1fr)] items-center gap-x-3 gap-y-4 rounded-xl bg-olive-deep p-6 text-paper-raised max-sm:p-5 sm:gap-x-5 sm:grid-cols-[72px_minmax(0,1fr)]">
      {/* eslint-disable-next-line @next/next/no-img-element -- small static SVG */}
      <img
        src="/icons/pages/find-bills.svg"
        alt=""
        className="h-14 w-14 rounded-xl bg-paper-raised p-1.5 sm:h-[72px] sm:w-[72px]"
      />
      {/* On phones the sentence drops below the logo, to the full width. */}
      <div className="contents sm:block">
        <h1 className="font-display text-2xl font-bold leading-7 sm:text-[28px] sm:leading-[34px] tracking-[-0.02em]">Search Hawai&#699;i legislation</h1>
        <p className="col-span-2 text-sm sm:mt-1.5">
          Find a bill, follow it, and speak up before the vote.{' '}
          {/* The guide is for members; Learn is open to everyone. */}
          <Link href={user ? '/guide' : '/learn'} className={PANEL_LINK}>
            {user ? 'Read the quick guide' : 'Learn how a bill becomes law'}
          </Link>
        </p>
      </div>
      <div className="col-span-2">{children}</div>
      <p
        className={cn('flex flex-wrap gap-x-4 gap-y-1 text-sm col-span-2', !showSuggestions && 'invisible')}
        aria-hidden={!showSuggestions || undefined}
      >
        <span>Try</span>
        {SUGGESTIONS.map((term, i) => (
          <button key={term} type="button" onClick={() => onSuggestionClick(term)} className={cn(PANEL_LINK, i === SUGGESTIONS.length - 1 && 'max-sm:hidden')}>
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
