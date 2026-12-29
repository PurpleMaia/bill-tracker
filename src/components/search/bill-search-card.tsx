'use client';

import React from 'react';
import { TrackButton } from './track-button';
import { BillBadges } from '@/components/bills/bill-badges';
import { MiniTrack } from '@/components/bills/mini-track';
import { Bone, Bones } from '@/components/ui/bone';
import { billStatusPhrase, billTone, companionNote, TONE_CLASS } from '@/lib/bills/bill-status-line';
import { formatNames } from '@/lib/bills/team-activity';
import { currentDraftHint } from '@/lib/versions/bill-versions';
import { draftSuffix, plainNumber } from '@/lib/bills/companions';
import { cn, formatBillHeadline } from '@/lib/core/utils';
import type { BillSearchResult } from '@/types/legislation';

/**
 * Wraps query matches in <mark> so users can see WHY a bill matched. Splits on
 * whitespace and escapes each token, since the query is user input.
 */
function highlight(text: string, query: string): React.ReactNode {
  const tokens = query.trim().split(/\s+/).filter((t) => t.length > 1);
  if (tokens.length === 0) return text;

  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = new RegExp(`(${escaped.join('|')})`, 'gi');

  // `i % 2 === 1` alone identifies the captured groups from String.split.
  return text.split(pattern).map((part, i) =>
    i % 2 === 1 ? (
      <mark key={i} className="rounded-[2px] bg-alaea-100 text-inherit">
        {part}
      </mark>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    ),
  );
}

// Shared by the card and its skeleton, so a loaded list lands exactly on it.
const CARD =
  'grid min-h-[100px] grid-cols-1 overflow-hidden rounded-xl border bg-paper-raised lg:grid-cols-[200px_minmax(0,1fr)_auto]';
const AT = 'col-start-1 row-start-1 min-w-0 flex flex-col px-4 py-3';
const WHAT = 'col-start-1 row-start-2 min-h-[126px] min-w-0 px-4 pb-4 pt-3 lg:col-start-2 lg:row-start-1 lg:min-h-0 lg:pb-3 lg:[container-type:inline-size]';
const GO = 'relative z-10 col-start-1 row-start-1 self-center justify-self-end pr-4 lg:col-start-3 lg:self-start lg:pt-3';

interface BillSearchCardProps {
  bill: BillSearchResult;
  query: string;
  onCardClick: (billId: string) => void;
  /** Say which session the bill is from. Not when the list is all one session. */
  showYear?: boolean;
}

/**
 * One bill in Find Bills. The tinted block says where it stands, in its phase
 * colour; the rest says what it is. Clicking anywhere opens the details.
 */
function BillSearchCardComponent({ bill, query, onCardClick, showYear = true }: BillSearchCardProps) {
  const headline = formatBillHeadline(bill) ?? bill.bill_title;
  // The official title only when a nickname hides it: it is searchable, so a
  // match there would otherwise look like no match at all.
  const officialTitle = bill.nickname?.trim() ? formatBillHeadline({ bill_title: bill.bill_title }) : null;
  const where = { bill_number: bill.bill_number, status: bill.bill_status, dead: bill.dead, companion: bill.companion };
  const kind = billTone(where);
  const tone = TONE_CLASS[kind];
  const note = companionNote(where);
  // The button already says when it is only you.
  const team = bill.tracked_by_team?.length ? formatNames([...(bill.is_tracked ? ['you'] : []), ...bill.tracked_by_team]) : null;
  const drafts = bill.drafts || draftSuffix(bill.bill_number);

  return (
    <article
      className={cn(
        CARD,
        'relative transition-colors duration-100 hover:border-rule-strong has-[h3_button:focus-visible]:ring-2 has-[h3_button:focus-visible]:ring-ring has-[h3_button:focus-visible]:ring-offset-2',
      )}
    >
      <div className={cn(AT, tone.bg)}>
        <p className="docket truncate text-[15px] leading-5">
          {highlight(plainNumber(bill.bill_number), query)}
          {drafts && <span title={currentDraftHint(drafts)} className="ml-1.5 text-[13px] tracking-normal">{drafts}</span>}
        </p>
        <p className={cn('mt-0.5 truncate text-sm font-bold', tone.text)}>
          {billStatusPhrase(where, bill.latest_update?.statustext, new Date())}
        </p>
        <MiniTrack tone={kind} status={bill.bill_status} dead={bill.dead} className="mt-auto max-w-[160px] pt-2 lg:max-w-none" />
      </div>

      <div className={WHAT}>
        <div className="items-center gap-x-3 lg:[@container(min-width:380px)]:flex">
          <h3 className="min-w-0 font-display text-[17px] font-bold leading-[22px] tracking-[-0.01em]">
            {/* The title is the control; its ::before spreads the click area over the card. */}
            <button
              type="button"
              onClick={() => onCardClick(bill.id)}
              title={headline}
              className="block w-full truncate text-left before:absolute before:inset-0 hover:underline focus-visible:outline-none"
            >
              {highlight(headline, query)}
            </button>
          </h3>
          <BillBadges
            year={showYear ? bill.year : null}
            committeeAssignment={bill.committee_assignment}
            companion={bill.companion}
            onOpenCompanion={onCardClick}
            className="mt-1.5 shrink-0 lg:mt-1 lg:flex-nowrap lg:[@container(min-width:380px)]:mt-0"
          />
        </div>
        <p className={cn('mt-1 text-sm', note || team ? 'truncate' : 'line-clamp-2 lg:line-clamp-1 lg:[@container(min-width:380px)]:line-clamp-2')}>
          {officialTitle && <>{highlight(officialTitle, query)}. </>}
          {highlight(bill.description, query)}
        </p>
        {team && <p className="truncate text-sm text-ink-muted">Tracked by {team}</p>}
        {note && <p className="text-sm font-semibold text-alaea-800 lg:hidden lg:[@container(min-width:380px)]:line-clamp-1">{note}</p>}
      </div>

      <div className={GO}>
        <TrackButton bill={bill} billId={bill.id} billNumber={bill.bill_number} initialTracked={bill.is_tracked} />
      </div>
    </article>
  );
}

// Memoized: with 40 cards per page and several pages accumulated, re-rendering
// every card on each keystroke is the main render cost to avoid.
export const BillSearchCard = React.memo(BillSearchCardComponent);

/** The card while the list loads: same grid, same heights. */
export function BillCardSkeleton() {
  return (
    <div className={CARD}>
      <Bones className={cn(AT, 'bg-paper')}>
        <Bone className="my-1 h-3 w-[72px]" />
        <Bone className="mb-1 mt-1.5 h-3 w-[120px]" />
        <Bone className="mt-auto h-[5px] w-full max-w-[160px] lg:max-w-none" />
      </Bones>
      <Bones className={WHAT}>
        <div className="items-center gap-3 lg:flex">
          <Bone className="my-[3px] h-4 w-[150px]" />
          <Bone className="mt-1.5 h-6 w-12 lg:mt-0" />
        </div>
        <Bone className="mt-2 h-3 w-[92%]" />
        <Bone className="mt-2 h-3 w-[60%]" />
      </Bones>
      <Bones className={GO}>
        <Bone className="h-8 w-[88px] rounded-md" />
      </Bones>
    </div>
  );
}
