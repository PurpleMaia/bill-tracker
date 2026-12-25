'use client';

import { useState } from 'react';
import { Pencil, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { LoginLink } from '@/components/auth/login-link';
import { Bone, Bones } from '@/components/ui/bone';
import { BetaTag } from '@/components/ui/beta-tag';
import { Button } from '@/components/ui/button';
import { TrackButton } from '@/components/search/track-button';
import { TOPIC_CHIP, TopicName } from './topic-chip';
import { InterestPickerDialog } from './interest-picker-dialog';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useHeldLoading } from '@/hooks/use-held-loading';
import { data } from '@/lib/data-client';
import { billStatusPhrase, billTone, TONE_CLASS } from '@/lib/bills/bill-status-line';
import { RECOMMENDATION_TOPICS } from '@/lib/bills/recommendation-topics';
import { plainNumber } from '@/lib/bills/companions';
import { cn, formatBillHeadline } from '@/lib/core/utils';
import { APPEAR } from '@/lib/core/motion';
import type { RecommendedBill } from '@/types/legislation';

/** Cards in the wide column before "See more". */
const PER_PAGE = 4;

const PANEL = 'rounded-xl border bg-paper-raised p-4';
const CARD = 'relative overflow-hidden rounded-xl border bg-paper-raised';
const CARD_AT = 'flex items-baseline gap-2 px-3 py-2';
const CARD_WHAT = 'flex h-[92px] flex-col justify-between px-3 py-2.5';
// One sideways row, the next card showing at the edge; a column from 1240px.
const LIST =
  '-mx-4 grid snap-x snap-proximity auto-cols-[272px] grid-flow-col gap-3 overflow-x-auto scroll-px-4 px-4 min-[1240px]:mx-0 min-[1240px]:px-0 min-[1240px]:grid-flow-row min-[1240px]:grid-cols-1 min-[1240px]:overflow-visible';

function RecommendationCard({ bill, topic, onOpenBill }: { bill: RecommendedBill; topic: string | null; onOpenBill: (bill: RecommendedBill) => void }) {
  // The topic being looked at is the one worth naming.
  const matched = topic ? [topic, ...bill.matched.filter((m) => m !== topic)] : bill.matched;
  const where = { bill_number: bill.bill_number, status: bill.bill_status, dead: bill.dead, companion: bill.companion };
  const tone = TONE_CLASS[billTone(where, bill.latest_update?.statustext)];
  return (
    <article
      className={cn(
        CARD,
        'transition-colors duration-100 hover:border-rule-strong has-[h3_button:focus-visible]:ring-2 has-[h3_button:focus-visible]:ring-inset has-[h3_button:focus-visible]:ring-ring',
      )}
    >
      <div className={cn(CARD_AT, tone.bg)}>
        <span className="docket shrink-0 leading-5">{plainNumber(bill.bill_number)}</span>
        <span className={cn('truncate text-sm font-bold', tone.text)}>
          {billStatusPhrase(where, bill.latest_update?.statustext, new Date())}
        </span>
      </div>
      <div className={CARD_WHAT}>
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-display text-[15px] font-bold leading-5">
            <button
              type="button"
              onClick={() => onOpenBill(bill)}
              className="line-clamp-2 text-left before:absolute before:inset-0 hover:underline focus-visible:outline-none"
            >
              {formatBillHeadline(bill) ?? bill.bill_title}
            </button>
          </h3>
          <div className="relative z-10 shrink-0">
            <TrackButton billId={bill.id} billNumber={bill.bill_number} initialTracked={bill.is_tracked} />
          </div>
        </div>
        {matched.length > 0 && (
          <p className="flex items-center gap-2 text-[13px] font-semibold">
            <span className="sr-only">Topic: </span>
            <TopicName label={matched[0]} />
            {matched.length > 1 && (
              <span className="shrink-0 font-normal text-ink-muted" title={matched.slice(1).join(', ')}>
                +{matched.length - 1}
              </span>
            )}
          </p>
        )}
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
          <div className="flex justify-between">
            <Bone className="mt-1 h-3 w-2/5" />
            <Bone className="h-8 w-[88px] rounded-md" />
          </div>
          <Bone className="h-6 w-1/2 rounded-full" />
        </div>
      </Bones>
    </div>
  );
}

/**
 * The viewer's recommendations and the topics behind them. The page reads it
 * too: only recommendations worth a column get one.
 */
export function useRecommendations() {
  const { user, activeTenant, preferences } = useAuth();
  const tenantId = activeTenant?.tenantId ?? null;
  const topics = preferences?.interest_topics ?? [];
  const keywords = preferences?.interest_keywords ?? [];
  const query = useQuery({
    // Keyed by org (tracked bills are left out per org) and by interests, so new
    // topics load fresh instead of showing the old matches until the refetch lands.
    queryKey: ['recommendations', tenantId, [...topics, '|', ...keywords].join('\n')],
    queryFn: () => data.recommendations.get({ tenantId }),
    enabled: !!user,
  });
  const names = [
    ...RECOMMENDATION_TOPICS.filter((t) => topics.includes(t.id)).map((t) => t.label),
    ...keywords,
  ];
  const items = query.data?.items ?? [];
  const loading = useHeldLoading(!!user && names.length > 0 && query.isLoading);
  return {
    signedIn: !!user,
    names,
    items,
    loading,
    isError: query.isError,
    refetch: query.refetch,
    /** There are bills to show, or about to be. */
    hasBills: loading || items.length > 0,
  };
}

interface RecommendedBillsProps {
  recs: ReturnType<typeof useRecommendations>;
  /**
   * Opens the bill's details. Passes the whole bill (not just its id) so the
   * page can show Track in the dialog even when the bill isn't in its search results.
   */
  onOpenBill: (bill: RecommendedBill) => void;
  onHide: () => void;
  className?: string;
}

/**
 * Bills matched to the viewer's topics, in a white panel: beside the results on
 * wide screens, where it stays in view as the page scrolls, and a sideways row
 * above them on narrow ones. With no bills to show
 * it is one slim row asking for topics, so it never holds an empty column.
 */
export function RecommendedBills({ recs, onOpenBill, onHide, className }: RecommendedBillsProps) {
  const { signedIn, names, items, loading, isError, refetch, hasBills } = recs;
  const [pickerOpen, setPickerOpen] = useState(false);
  const [seeAll, setSeeAll] = useState(false);
  const [allTopics, setAllTopics] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  // A picked topic can be removed in the picker; the panel then shows everything.
  const topic = picked && names.includes(picked) ? picked : null;
  const matching = topic ? items.filter((bill) => bill.matched.includes(topic)) : items;
  // Closed, the row holds one topic: the picked one, or else the first.
  const listed = allTopics ? names : [topic ?? names[0]];
  const picker = <InterestPickerDialog open={pickerOpen} onOpenChange={setPickerOpen} />;
  const hide = (
    <Button variant="ghost" size="icon-sm" className="-mr-2 shrink-0 max-md:h-10 max-md:w-10" aria-label="Hide recommendations" title="Hide" onClick={onHide}>
      <X aria-hidden="true" />
    </Button>
  );

  if (!hasBills) {
    const noMatch = signedIn && names.length > 0;
    return (
      <section aria-labelledby="recs-title" className={cn(PANEL, 'flex items-start gap-3 md:items-center', className)}>
        <div className="flex min-w-0 flex-1 flex-col items-start gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 id="recs-title" className="font-display text-[17px] font-bold leading-[22px]">Get bills picked for you</h2>
            <p className="text-sm text-ink-muted">
              {isError
                ? 'We could not load your recommendations.'
                : noMatch
                  ? 'No bills match your topics yet.'
                  : 'Choose the topics you care about and we will match bills to them.'}
            </p>
          </div>
          {isError ? (
            <Button variant="outline" onClick={() => void refetch()}>Try again</Button>
          ) : signedIn ? (
            <Button variant={noMatch ? 'outline' : 'act'} onClick={() => setPickerOpen(true)}>
              {noMatch ? 'Change topics' : 'Choose topics'}
            </Button>
          ) : (
            <Button asChild variant="act">
              <LoginLink>Log in to choose topics</LoginLink>
            </Button>
          )}
        </div>
        {hide}
        {picker}
      </section>
    );
  }

  return (
    <section aria-labelledby="recs-title" aria-busy={loading || undefined} className={cn(PANEL, 'flex flex-col overflow-hidden', className)}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <h2 id="recs-title" className="font-display text-[17px] font-bold leading-[22px]">Recommended</h2>
          <BetaTag />
        </div>
        <div className="flex shrink-0">
          <Button variant="ghost" size="icon-sm" className="max-md:h-10 max-md:w-10" aria-label="Change topics" title="Change topics" onClick={() => setPickerOpen(true)}>
            <Pencil aria-hidden="true" />
          </Button>
          {hide}
        </div>
      </div>
      {/* Pressing a topic narrows the panel to it; pressing it again shows everything. */}
      <div role="group" aria-label="Your topics" className={cn('-m-1 mb-3 mt-1 flex shrink-0 gap-1.5 p-1', allTopics && 'always-scrollbar flex-wrap min-[1240px]:max-h-[146px] min-[1240px]:overflow-y-auto')}>
        {listed.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={topic === name}
            className={TOPIC_CHIP}
            onClick={() => {
              setPicked(topic === name ? null : name);
              setSeeAll(false);
            }}
          >
            <TopicName label={name} />
          </button>
        ))}
        {names.length > 1 && (
          <button
            type="button"
            className={cn(TOPIC_CHIP, 'shrink-0 pl-3')}
            aria-expanded={allTopics}
            aria-label={allTopics ? 'Show fewer topics' : `Show ${names.length - 1} more topics`}
            onClick={() => setAllTopics(!allTopics)}
          >
            {allTopics ? 'Less' : `+${names.length - 1}`}
          </button>
        )}
      </div>
      {/* In the column only this part scrolls: the topics and See more stay put. */}
      <div className="always-scrollbar min-h-0 min-[1240px]:-mr-3 min-[1240px]:overflow-y-auto min-[1240px]:pr-3">
      {loading ? (
        <div className={LIST}>
          {Array.from({ length: PER_PAGE }, (_, i) => (
            <RecommendationSkeleton key={i} />
          ))}
        </div>
      ) : matching.length === 0 ? (
        <p className="text-sm text-ink-muted">No bills for this topic right now.</p>
      ) : (
        <ul key={topic} className={cn(LIST, APPEAR)}>
          {matching.map((bill, i) => (
            <li key={bill.id} className={cn('snap-start', !seeAll && i >= PER_PAGE && 'min-[1240px]:hidden')}>
              <RecommendationCard bill={bill} topic={topic} onOpenBill={onOpenBill} />
            </li>
          ))}
        </ul>
      )}
      </div>
      {!loading && matching.length > PER_PAGE && (
        <Button
          variant="outline"
          className="mt-4 hidden w-full shrink-0 min-[1240px]:inline-flex"
          aria-expanded={seeAll}
          onClick={() => setSeeAll(!seeAll)}
        >
          {seeAll ? 'See fewer' : `See ${matching.length - PER_PAGE} more`}
        </Button>
      )}
      {picker}
    </section>
  );
}
