'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { LoginLink } from '@/components/auth/login-link';
import { Bone, Bones } from '@/components/ui/bone';
import { TrackButton } from '@/components/search/track-button';
import { InterestPickerDialog } from './interest-picker-dialog';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useHeldLoading } from '@/hooks/use-held-loading';
import { data } from '@/lib/data-client';
import { billStatusPhrase, billTone, spacedNumber, TONE_CLASS } from '@/lib/bills/bill-status-line';
import { RECOMMENDATION_TOPICS } from '@/lib/bills/recommendation-topics';
import { cn, formatBillHeadline } from '@/lib/core/utils';
import { APPEAR } from '@/lib/core/motion';
import type { RecommendedBill } from '@/types/legislation';

/** Cards shown at a time in the wide column; "Show more" adds as many again. */
const PER_PAGE = 4;
/** Cards in the sideways row on narrower screens. */
const ROW_MAX = 12;
/** Topics written out before "and N more". */
const TOPICS_SHOWN = 4;

const LINK = 'text-sm font-semibold text-ulu underline decoration-1 underline-offset-[3px] hover:decoration-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const CARD = 'relative overflow-hidden rounded-xl border bg-paper-raised';
const CARD_AT = 'flex items-baseline gap-2 px-3 py-2';
const CARD_WHAT = 'flex h-[78px] items-center justify-between gap-2 px-3';
// One sideways row, the next card showing at the edge; a column from 1240px.
const LIST =
  '-mx-4 grid snap-x snap-proximity auto-cols-[272px] grid-flow-col gap-3 overflow-x-auto scroll-px-4 px-4 md:mx-0 md:scroll-px-0 md:px-0 min-[1240px]:grid-flow-row min-[1240px]:auto-cols-auto min-[1240px]:overflow-visible';

function RecommendationCard({ bill, onOpenBill }: { bill: RecommendedBill; onOpenBill: (bill: RecommendedBill) => void }) {
  const where = { bill_number: bill.bill_number, status: bill.bill_status, dead: bill.dead, companion: bill.companion };
  const tone = TONE_CLASS[billTone(where)];
  return (
    <article
      className={cn(
        CARD,
        'transition-colors duration-100 hover:border-rule-strong has-[h3_button:focus-visible]:ring-2 has-[h3_button:focus-visible]:ring-inset has-[h3_button:focus-visible]:ring-ring',
      )}
    >
      <div className={cn(CARD_AT, tone.bg)}>
        <span className="docket shrink-0 leading-5">{spacedNumber(bill.bill_number)}</span>
        <span className={cn('truncate text-sm font-bold', tone.text)}>
          {billStatusPhrase(where, bill.latest_update?.statustext, new Date())}
        </span>
      </div>
      <div className={CARD_WHAT}>
        <div className="min-w-0">
          <h3 className="font-display text-[15px] font-bold leading-5">
            <button
              type="button"
              onClick={() => onOpenBill(bill)}
              className="line-clamp-2 text-left before:absolute before:inset-0 hover:underline focus-visible:outline-none"
            >
              {formatBillHeadline(bill) ?? bill.bill_title}
            </button>
          </h3>
          {bill.matched.length > 0 && (
            <p className="truncate text-[13px] leading-[18px] text-ink-muted">Matches {bill.matched[0].toLowerCase()}</p>
          )}
        </div>
        <div className="relative z-10">
          <TrackButton billId={bill.id} billNumber={bill.bill_number} initialTracked={bill.is_tracked} />
        </div>
      </div>
    </article>
  );
}

function RecommendationSkeleton() {
  return (
    <div className={CARD}>
      <Bones>
        <div className={cn(CARD_AT, 'bg-paper')}>
          <Bone className="my-1 h-3 w-[170px]" />
        </div>
        <div className={CARD_WHAT}>
          <div className="w-1/2">
            <Bone className="h-3 w-full" />
            <Bone className="mt-2 h-3 w-4/5" />
          </div>
          <Bone className="h-8 w-[88px] rounded-md" />
        </div>
      </Bones>
    </div>
  );
}

interface RecommendedBillsProps {
  /**
   * Opens the bill's details. Passes the whole bill (not just its id) so the
   * page can show Track in the dialog even when the bill isn't in its search results.
   */
  onOpenBill: (bill: RecommendedBill) => void;
  /** Folded to its heading below 1240px, e.g. while searching. */
  folded: boolean;
  onFoldedChange: (folded: boolean) => void;
  /** Hidden from the wide layout's column; the page offers the way back. */
  hidden: boolean;
  onHide: () => void;
  className?: string;
}

export function RecommendedBills({ onOpenBill, folded, onFoldedChange, hidden, onHide, className }: RecommendedBillsProps) {
  const { user, activeTenant, preferences } = useAuth();
  const tenantId = activeTenant?.tenantId ?? null;
  const topics = preferences?.interest_topics ?? [];
  const keywords = preferences?.interest_keywords ?? [];
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pages, setPages] = useState(1);

  const { data: recs, isLoading, isError, refetch } = useQuery({
    // Keyed by org (tracked bills are left out per org) and by interests, so new
    // topics load fresh instead of showing the old matches until the refetch lands.
    queryKey: ['recommendations', tenantId, [...topics, '|', ...keywords].join('\n')],
    queryFn: () => data.recommendations.get({ tenantId }),
    enabled: !!user,
  });
  const loading = useHeldLoading(!!user && isLoading);

  if (!user) {
    return (
      <section aria-labelledby="recs-title" className={className}>
        <h2 id="recs-title" className="font-display text-[17px] font-bold leading-[22px]">Get bills picked for you</h2>
        <p className="mt-1 text-sm">
          Choose the topics you care about and we will match bills to them.{' '}
          <LoginLink className={LINK}>Log in to choose topics</LoginLink>
        </p>
      </section>
    );
  }

  const names = [
    ...RECOMMENDATION_TOPICS.filter((t) => topics.includes(t.id)).map((t) => t.label.toLowerCase()),
    ...keywords,
  ];
  const listed = names.slice(0, TOPICS_SHOWN).join(', ') + (names.length > TOPICS_SHOWN ? ` and ${names.length - TOPICS_SHOWN} more` : '');
  const changeTopics = (
    <button type="button" className={LINK} onClick={() => setPickerOpen(true)}>
      {names.length > 0 ? 'Change topics' : 'Choose topics'}
    </button>
  );
  const items = recs?.items ?? [];
  const shown = pages * PER_PAGE;

  return (
    <section aria-labelledby="recs-title" className={cn(hidden && 'min-[1240px]:hidden', className)}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="recs-title" className="font-display text-[17px] font-bold leading-[22px]">Recommended for you</h2>
        <button
          type="button"
          className={cn(LINK, 'min-[1240px]:hidden')}
          aria-expanded={!folded}
          aria-label={`${folded ? 'Show' : 'Hide'} recommendations`}
          onClick={() => onFoldedChange(!folded)}
        >
          {folded ? 'Show' : 'Hide'}
        </button>
        <button type="button" className={cn(LINK, 'hidden min-[1240px]:block')} aria-label="Hide recommendations" onClick={onHide}>
          Hide
        </button>
      </div>

      <div className={cn(folded && 'hidden min-[1240px]:block')} aria-busy={loading || undefined}>
        {isError ? (
          <p role="status" className="mt-1 text-sm">
            We could not load your recommendations.{' '}
            <button type="button" className={LINK} onClick={() => void refetch()}>
              Try again
            </button>
          </p>
        ) : (
          <>
            <p className="mb-3 mt-1 text-sm">
              {names.length === 0
                ? 'Pick a few topics and we will match bills to them. '
                : !loading && recs && items.length === 0
                  ? `No bills match your topics yet: ${listed}. `
                  : `From your topics: ${listed}. `}
              {changeTopics}
            </p>
            {loading ? (
              <div className={LIST}>
                {Array.from({ length: PER_PAGE }, (_, i) => (
                  <RecommendationSkeleton key={i} />
                ))}
              </div>
            ) : (
              items.length > 0 && (
                <ul className={cn(LIST, APPEAR)}>
                  {items.slice(0, Math.max(shown, ROW_MAX)).map((bill, i) => (
                    <li key={bill.id} className={cn('snap-start', i >= shown && 'min-[1240px]:hidden', i >= ROW_MAX && 'max-[1239px]:hidden')}>
                      <RecommendationCard bill={bill} onOpenBill={onOpenBill} />
                    </li>
                  ))}
                </ul>
              )
            )}
            {!loading && items.length > shown && (
              <button type="button" className={cn(LINK, 'mt-3 hidden text-sm min-[1240px]:block')} onClick={() => setPages((n) => n + 1)}>
                Show more
              </button>
            )}
          </>
        )}
      </div>
      <InterestPickerDialog open={pickerOpen} onOpenChange={setPickerOpen} />
    </section>
  );
}
