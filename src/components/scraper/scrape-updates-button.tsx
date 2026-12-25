'use client';

import { useState } from 'react';
import { scrapeForUpdatesAction } from '@/app/actions/scraper';
import type { Bill, StatusUpdate } from '@/types/legislation';

interface Props {
  bill: Pick<Bill, 'id' | 'archived'>;
  onRefresh: (description: string, committee_assignment: string, introducers: string, updates: StatusUpdate[]) => void;
  className?: string;
}

const WORDS = {
  idle: 'Check for updates',
  checking: 'Checking',
  done: 'Up to date',
  failed: 'Could not check. Try again',
} as const;

/**
 * Fetches this bill's latest history from the Legislature's site and hands it to
 * the caller; saving is the scraper's job. The result shows in the button's own
 * words, so nothing around it moves. Archived bills no longer change (the
 * scraper refuses them too), so they get no button.
 */
export function CheckForUpdates({ bill, onRefresh, className }: Props) {
  const [state, setState] = useState<keyof typeof WORDS>('idle');
  if (bill.archived) return null;

  const check = async () => {
    setState('checking');
    try {
      const result = await scrapeForUpdatesAction(bill.id);
      if (!result) throw new Error('Empty scrape result');
      const { description, committee_assignment, introducers, updates } = result.individualBill;
      onRefresh(description, committee_assignment, introducers, updates);
      setState('done');
    } catch (error) {
      console.warn('Could not scrape individual bill', bill.id, error);
      setState('failed');
    }
  };

  return (
    <button
      type="button"
      onClick={() => void check()}
      disabled={state === 'checking' || state === 'done'}
      className={className}
    >
      <span aria-live="polite">{WORDS[state]}</span>
    </button>
  );
}
