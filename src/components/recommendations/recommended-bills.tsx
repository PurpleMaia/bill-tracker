'use client';

import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Pencil, RefreshCw, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { LoginLink } from '@/components/auth/login-link';
import { Bone, Bones } from '@/components/ui/bone';
import { NewTag } from '@/components/ui/new-tag';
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
import { APPEAR, crossFade } from '@/lib/core/motion';
import { columnHeight, fitColumn, fitRow, MAX_CARDS, nextPage, pageStart } from '@/lib/recommendations/fit-cards';
import type { RecommendedBill } from '@/types/legislation';

const PANEL = 'rounded-xl border bg-paper-raised p-4';
const CARD = 'relative flex h-full flex-col overflow-hidden rounded-xl border bg-paper-raised';
const CARD_AT = 'flex shrink-0 items-baseline gap-2 px-3 py-1';
const CARD_WHAT = 'flex min-h-0 flex-1 flex-col justify-between px-3 py-1.5';
// Phones swipe one sideways row of every bill, the next card showing at the
// edge. Wider screens never scroll: a row, or from 1240px a column, of as many
// cards as fit (`--n`), and Refresh shows the next ones.
const LIST = cn(
  '-mx-4 grid h-full snap-x snap-proximity auto-cols-[272px] auto-rows-[112px] grid-flow-col gap-3 overflow-x-auto scroll-px-4 px-4',
  'md:mx-0 md:grid-flow-row md:auto-cols-auto md:grid-cols-[repeat(var(--n),minmax(0,1fr))] md:overflow-visible md:px-0',
  'min-[1240px]:auto-rows-auto min-[1240px]:grid-cols-1 min-[1240px]:grid-rows-[repeat(var(--n),minmax(0,1fr))] min-[1240px]:gap-2',
);

interface CardProps {
  bill: RecommendedBill;
  topic: string | null;
  /** On a low screen the card is its title alone, without the topic. */
  short: boolean;
  onOpenBill: (bill: RecommendedBill) => void;
}

function RecommendationCard({ bill, topic, short, onOpenBill }: CardProps) {
  // The topic being looked at is the one worth naming.
  const matched = topic ? [topic, ...bill.matched.filter((m) => m !== topic)] : bill.matched;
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
            <TrackButton bill={bill} billId={bill.id} billNumber={bill.bill_number} initialTracked={bill.is_tracked} />
          </div>
        </div>
        {!short && matched.length > 0 && (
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

function RecommendationSkeleton({ short }: { short: boolean }) {
  return (
    <div className={CARD}>
      <Bones className="flex h-full flex-col">
        <div className={cn(CARD_AT, 'bg-paper')}>
          <Bone className="my-1 h-3 w-[170px]" />
        </div>
        <div className={CARD_WHAT}>
          <div className="flex justify-between">
            <Bone className="mt-1 h-3 w-2/5" />
            <Bone className="h-8 w-[88px] rounded-md" />
          </div>
          {!short && <Bone className="h-6 w-1/2 rounded-full" />}
        </div>
      </Bones>
    </div>
  );
}

interface CardPagesProps {
  bills: RecommendedBill[];
  loading: boolean;
  topic: string | null;
  offset: number;
  onOffset: (offset: number) => void;
  onOpenBill: (bill: RecommendedBill) => void;
}

/**
 * The cards, as many as fit, and Refresh for the rest. The column is as tall as
 * four cards and gives way when the screen is lower, so its height never
 * depends on what is in it and measuring settles at once.
 */
function CardPages({ bills, loading, topic, offset, onOffset, onOpenBill }: CardPagesProps) {
  const box = useRef<HTMLDivElement>(null);
  const total = loading ? MAX_CARDS : bills.length;
  const [{ count, short }, setFit] = useState({ count: Math.min(MAX_CARDS, total), short: false });
  const [presses, setPresses] = useState(0);
  // The cards Refresh replaced: they fade out on top of the new ones, which are
  // already in place, so the panel never blinks empty.
  const [leaving, setLeaving] = useState<RecommendedBill[] | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const next = window.matchMedia('(min-width: 1240px)').matches
        ? fitColumn(el.clientHeight, total)
        : { count: window.matchMedia('(min-width: 768px)').matches ? fitRow(el.clientWidth) : total, short: false };
      setFit((fit) => (fit.count === next.count && fit.short === next.short ? fit : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [total]);

  const start = pageStart(offset, count, total);
  const shown = bills.slice(start, start + count);
  const refresh = () => {
    setLeaving(shown);
    setPresses((n) => n + 1);
    onOffset(nextPage(offset, count, total));
  };
  const cards = (page: RecommendedBill[]) =>
    page.map((bill) => (
      <li key={bill.id} className="min-w-0 snap-start">
        <RecommendationCard bill={bill} topic={topic} short={short} onOpenBill={onOpenBill} />
      </li>
    ));
  return (
    <>
      <div
        ref={box}
        className="relative min-h-0 min-[1240px]:h-[var(--column)]"
        style={{ '--column': `${columnHeight(total)}px`, '--n': count } as CSSProperties}
      >
        {loading ? (
          <div className={LIST}>
            {Array.from({ length: count }, (_, i) => (
              <RecommendationSkeleton key={i} short={short} />
            ))}
          </div>
        ) : (
          <ul className={cn(LIST, APPEAR)}>{cards(shown)}</ul>
        )}
        {leaving && (
          <ul
            key={presses}
            aria-hidden="true"
            inert
            onAnimationEnd={(e) => e.target === e.currentTarget && setLeaving(null)}
            className={cn(LIST, 'pointer-events-none absolute inset-0 z-20 animate-swap-out motion-reduce:hidden')}
          >
            {cards(leaving)}
          </ul>
        )}
      </div>
      {!loading && total > count && (
        <div className="mt-2 hidden shrink-0 items-center justify-between gap-3 md:flex">
          <p className="text-sm text-ink-muted" aria-live="polite">
            {start + 1}&ndash;{start + shown.length} of {total}
          </p>
          <Button variant="outline" size="sm" onClick={refresh}>
            <RefreshCw
              aria-hidden="true"
              className="transition-transform duration-500 ease-out motion-reduce:transition-none"
              style={{ transform: `rotate(${presses * 360}deg)` }}
            />
            Refresh
          </Button>
        </div>
      )}
    </>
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
 * wide screens, where it stays in view as the page scrolls, and a row above
 * them on narrow ones. With no bills to show
 * it is one slim row asking for topics, so it never holds an empty column.
 */
export function RecommendedBills({ recs, onOpenBill, onHide, className }: RecommendedBillsProps) {
  const { signedIn, names, items, loading, isError, refetch, hasBills } = recs;
  const { activeTenant } = useAuth();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [allTopics, setAllTopics] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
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
                  ? 'No untracked bills match your topics right now.'
                  : 'Choose the topics you care about and we will match bills to them.'}
            </p>
          </div>
          {isError ? (
            <Button variant="outline" onClick={() => void refetch()}>Try again</Button>
          ) : signedIn ? (
            <Button variant={noMatch ? 'outline' : 'default'} onClick={() => setPickerOpen(true)}>
              {noMatch ? 'Change topics' : 'Choose topics'}
            </Button>
          ) : (
            <Button asChild>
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
    <section aria-labelledby="recs-title" aria-busy={loading || undefined} className={cn(PANEL, 'flex flex-col overflow-hidden min-[1240px]:p-3', className)}>
      <div className="flex shrink-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <h2 id="recs-title" className="font-display text-[17px] font-bold leading-[22px]">Recommended</h2>
          <NewTag />
        </div>
        <div className="flex shrink-0">
          <Button variant="ghost" size="icon-sm" className="max-md:h-10 max-md:w-10" aria-label="Change topics" title="Change topics" onClick={() => setPickerOpen(true)}>
            <Pencil aria-hidden="true" />
          </Button>
          {hide}
        </div>
      </div>
      {activeTenant && <p className="-mt-1 mb-2 shrink-0 text-sm text-ink-muted">Bills no one on your team tracks yet</p>}
      {/* Pressing a topic narrows the panel to it; pressing it again shows everything. */}
      <div role="group" aria-label="Your topics" className={cn('-m-1 mb-2 mt-0 flex shrink-0 gap-1.5 p-1', allTopics && 'always-scrollbar flex-wrap min-[1240px]:max-h-[146px] min-[1240px]:overflow-y-auto')}>
        {listed.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={topic === name}
            className={TOPIC_CHIP}
            onClick={() =>
              crossFade(() => {
                setPicked(topic === name ? null : name);
                setOffset(0);
              })
            }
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
      {!loading && matching.length === 0 ? (
        <p className="text-sm text-ink-muted">No bills for this topic right now.</p>
      ) : (
        <CardPages bills={matching} loading={loading} topic={topic} offset={offset} onOffset={setOffset} onOpenBill={onOpenBill} />
      )}
      {picker}
    </section>
  );
}
