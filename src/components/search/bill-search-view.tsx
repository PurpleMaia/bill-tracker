'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Lightbulb, Search, X } from 'lucide-react';
import { NewTag } from '@/components/ui/new-tag';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { UrlBillDetailsDialog } from '@/components/kanban/url-bill-details-dialog';
import { ActiveFilterChips } from './active-filter-chips';
import { BillCardSkeleton, BillSearchCard } from './bill-search-card';
import { SearchFilterRail } from './search-filter-rail';
import { SearchFiltersSheet } from './search-filters-sheet';
import { MadeBy, SearchIntro } from './search-intro';
import { RecommendedBills, useRecommendations } from '@/components/recommendations/recommended-bills';
import { ScrollToTopButton } from '@/components/main/scroll-to-top-button';
import { useBillSearch } from '@/hooks/use-bill-search';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useTrack } from '@/hooks/use-track';
import { useBillDialogParam } from '@/hooks/use-bill-dialog-param';
import { useHeldLoading } from '@/hooks/use-held-loading';
import { useRecommendationsHidden } from '@/hooks/use-recommendations-hidden';
import type { Bill, BillSearchResult } from '@/types/legislation';
import { hasNonBillParams } from '@/lib/bills/bill-dialog-url';
import {
  DEFAULT_FILTERS,
  parseSearchParams,
  resolveSortMode,
  SORT_MODES,
  activeFilterCount,
  type SearchFilters,
  type SortMode,
} from '@/lib/bills/search-params';
import { loadSearchFilters, saveSearchFilters } from '@/lib/bills/search-filter-storage';
import { cn } from '@/lib/core/utils';
import { APPEAR, crossFade, RISE_IN, riseDelay } from '@/lib/core/motion';

export function BillSearchView() {
  const { user, activeTenant } = useAuth();
  const isLoggedIn = Boolean(user);
  // Seed filters from the URL once, so a link into the page (e.g. a board
  // column's "+" -> /find-bills?stages=…&tracked=untracked) lands pre-filtered.
  // Lazy init reads the params a single time; the filter controls own state
  // thereafter (they don't push back to the URL). A missing `years` param keeps
  // the default live-session scope rather than widening to all sessions.
  const searchParams = useSearchParams();
  // Whether the entry URL carried filter params. A deep link must win over
  // stored filters; only when the URL is bare do we restore the last session.
  const urlHadParams = useRef(false);
  const [filters, setFilters] = useState<SearchFilters>(() => {
    const raw = new URLSearchParams(searchParams.toString());
    // `bill` only reopens a dialog (see useBillDialogParam); it isn't a filter.
    urlHadParams.current = hasNonBillParams(raw.toString());
    const parsed = parseSearchParams(raw);
    return { ...parsed, years: parsed.years.length ? parsed.years : DEFAULT_FILTERS.years };
  });

  // Restore the last-used filters from localStorage AFTER mount (the read must
  // run client-side; a lazy initializer would see no `window` during SSR and
  // React doesn't re-run it on hydration). A deep link with params wins, so we
  // only restore when the entry URL was bare. `hydrated` is state, not a ref,
  // so flipping it commits a render before the persist effect runs — the
  // initial defaults can never overwrite what's stored.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    if (!urlHadParams.current) {
      const stored = loadSearchFilters();
      if (stored) setFilters(stored);
    }
    setHydrated(true);
    // Run once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist filter changes so they survive navigation and reload. Gated on
  // `hydrated` so the persist effect first runs only after the restore above
  // has committed — the initial defaults are never written over stored filters.
  useEffect(() => {
    if (!hydrated) return;
    saveSearchFilters(filters);
  }, [hydrated, filters]);
  const { billId: openBillId, open: openBillDialog } = useBillDialogParam();
  const {
    bills,
    totalCount,
    debouncedQuery,
    resultSetKey,
    isLoading,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    error,
    refetch,
  } = useBillSearch(filters, activeTenant?.tenantId);

  // One bill_search event per distinct non-empty query, once its results have
  // landed (isFetching also covers the placeholder-data window, where
  // totalCount is still the previous query's).
  const track = useTrack();
  const lastTrackedQuery = useRef<string | null>(null);
  useEffect(() => {
    const q = debouncedQuery.trim();
    if (!q || isLoading || isFetching || error || lastTrackedQuery.current === q) return;
    lastTrackedQuery.current = q;
    track('bill_search', { query: q, resultCount: totalCount });
  }, [debouncedQuery, isLoading, isFetching, error, totalCount, track]);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const resultsRef = useRef<HTMLDivElement | null>(null);
  // The page itself scrolls (the layout's <main>), not an inner pane, so the
  // wheel/trackpad works anywhere on the page.
  const [scrollEl, setScrollEl] = useState<HTMLElement | null>(null);

  const handleClear = useCallback(() => setFilters(DEFAULT_FILTERS), []);
  const handleCardClick = useCallback((billId: string) => openBillDialog(billId), [openBillDialog]);
  // A recommended bill may not be in the loaded search pages, so remember it:
  // the dialog's header and Track button come from whichever list holds the open bill.
  const [openedRecommendation, setOpenedRecommendation] = useState<BillSearchResult | null>(null);
  const handleRecommendationOpen = useCallback(
    (bill: BillSearchResult) => {
      setOpenedRecommendation(bill);
      openBillDialog(bill.id);
    },
    [openBillDialog],
  );

  // Auto-load the next page when the sentinel scrolls into view. The visible
  // "Load more" button below stays the keyboard-accessible path — scroll-driven
  // loading alone is a screen-reader trap.
  //
  // `root` is the page's scroll container (<main>), which clips the viewport.
  useEffect(() => {
    setScrollEl(resultsRef.current?.closest('main') ?? null);
  }, []);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasNextPage || isFetchingNextPage) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) fetchNextPage();
      },
      { root: scrollEl, rootMargin: '400px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, scrollEl]);

  // A new filter set is a new result list — jump back to the top so the user
  // isn't left mid-way down a list they didn't scroll.
  useEffect(() => {
    scrollEl?.scrollTo({ top: 0 });
  }, [
    debouncedQuery,
    filters.years,
    filters.chambers,
    filters.stages,
    filters.deadFilter,
    filters.trackedFilter,
    filters.introducerIds,
    filters.committees,
    filters.companionOnly,
    filters.fiscalOnly,
    filters.sort,
  ]);

  const hasQuery = filters.q.trim().length > 0;
  const recs = useRecommendations();
  const [recsHidden, setRecsHidden] = useRecommendationsHidden();
  // Only bills earn the wide layout's column; an invitation is a slim row.
  const recsColumn = recs.hasBills && !recsHidden;
  const showSkeleton = useHeldLoading(isLoading);

  // The page rises into place once, on arrival, like Community. After that,
  // new results and the recommendations change in place and only fade.
  const recsToggled = useRef(false);
  const toggleRecs = (hidden: boolean) => {
    recsToggled.current = true;
    crossFade(() => setRecsHidden(hidden));
  };
  const resultsIn = !isLoading && !showSkeleton;
  const firstSet = useRef<string | null>(null);
  const listArrived = useRef(false);
  useEffect(() => {
    if (!resultsIn) return;
    if (firstSet.current === null) firstSet.current = resultSetKey;
    else if (firstSet.current !== resultSetKey) listArrived.current = true;
  }, [resultsIn, resultSetKey]);
  const listRises = !listArrived.current && (firstSet.current === null || firstSet.current === resultSetKey);
  const sort = resolveSortMode(filters);
  // With nothing typed there is nothing to match, so the same order (rank, then
  // newest change) is simply the most recently updated first.
  const sortLabels: Record<SortMode, string> = {
    relevance: filters.q.trim() ? 'Best match' : 'Recently updated',
    hearing: 'Soonest hearing',
    title: 'Title A to Z',
  };
  // The dialog takes only a bill id; the Track control needs the bill number for
  // its label and toasts, so resolve the open row from the loaded results.
  const openBill = openBillId
    ? (bills.find((b) => b.id === openBillId) ??
      (openedRecommendation?.id === openBillId ? openedRecommendation : undefined))
    : undefined;

  return (
    <div
      className={cn(
        'mx-auto grid w-full max-w-[1344px] grid-cols-[minmax(0,1fr)] gap-x-6 px-4 pb-8 pt-6',
        "[grid-template-areas:'top'_'recs'_'list']",
        "md:grid-cols-[196px_minmax(0,1fr)] md:grid-rows-[auto_auto_1fr] md:px-8 md:pb-12 md:pt-8 md:[grid-template-areas:'filters_top'_'filters_recs'_'filters_list']",
        recsColumn &&
          "min-[1240px]:grid-cols-[196px_minmax(0,1fr)_288px] min-[1240px]:grid-rows-[auto_1fr] min-[1240px]:[grid-template-areas:'filters_top_recs'_'filters_list_recs']",
      )}
    >
      {/* Sticky, so the filters stay in reach; scrolls on its own only when
          taller than the screen. Phones open the same controls from Filters. */}
      <aside
        aria-label="Filters"
        className={cn(
          'always-scrollbar sticky top-8 hidden max-h-[calc(100dvh-136px)] self-start overflow-y-auto pb-1 pl-1 pr-3 [grid-area:filters] md:-ml-1 md:-mr-3 md:block',
          RISE_IN,
        )}
      >
        <SearchFilterRail filters={filters} onChange={setFilters} onClear={handleClear} loggedIn={isLoggedIn} />
      </aside>

      <div className={cn('min-w-0 [grid-area:top]', RISE_IN)}>
        <SearchIntro onSuggestionClick={(term) => setFilters({ ...filters, q: term })} showSuggestions={!hasQuery}>
          <label htmlFor="bill-search" className="sr-only">
            Search bills by number, title or topic
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ink-muted" aria-hidden="true" />
            <Input
              id="bill-search"
              type="text"
              role="searchbox"
              placeholder="Bill number, title or topic"
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
              className="h-11 bg-paper-raised pl-11 pr-11 text-base text-ink sm:text-[15px]"
            />
            {hasQuery && (
              <button
                type="button"
                onClick={() => setFilters({ ...filters, q: '' })}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-2 text-ink-muted hover:bg-paper-sunk hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </SearchIntro>
      </div>

      {!recsHidden && (
        <RecommendedBills
          recs={recs}
          onOpenBill={handleRecommendationOpen}
          onHide={() => toggleRecs(true)}
          className={cn('mt-4 min-w-0 self-start [grid-area:recs]', !recsToggled.current && RISE_IN, recsColumn && 'min-[1240px]:sticky min-[1240px]:top-8 min-[1240px]:mt-0 min-[1240px]:max-h-[calc(100dvh-120px)]')}
        />
      )}

      <div ref={resultsRef} className="min-w-0 [grid-area:list]" aria-busy={showSkeleton || undefined}>
        {/* On phones the Recommendations button takes the first line with the count,
            and Sort and Filters share the next. */}
        <div
          className={cn('mb-3 mt-6 flex min-h-8 items-center justify-between gap-x-4 gap-y-1.5 max-md:gap-x-3', RISE_IN, recsHidden && 'max-md:flex-wrap')}
          style={riseDelay(1)}
        >
          <p className="min-w-0 flex-1 text-sm" aria-live="polite">
            {showSkeleton ? (
              'Loading bills'
            ) : error ? null : (
              <>
                <b className="font-bold">{totalCount.toLocaleString()}</b> {totalCount === 1 ? 'bill' : 'bills'}
              </>
            )}
          </p>
          {recsHidden && (
            <Button size="xs" className="px-3 text-sm max-md:h-10" onClick={() => toggleRecs(false)}>
              <Lightbulb aria-hidden="true" />
              Recommendations
              <NewTag />
            </Button>
          )}
          {recsHidden && <span className="basis-full md:hidden" aria-hidden="true" />}
          <div className={cn('flex items-center gap-2 text-sm', recsHidden && 'max-md:flex-1')}>
            <span className="hidden lg:inline" aria-hidden="true">
              Sort by
            </span>
            {/* Shows the effective order ('auto' resolved); picking one pins it.
                While 'auto', the value is a key no item has, so picking the
                option already shown still fires onValueChange and pins it. */}
            <Select
              value={filters.sort === 'auto' ? `auto:${sort}` : filters.sort}
              onValueChange={(next) => setFilters({ ...filters, sort: next as SortMode })}
            >
              <SelectTrigger aria-label="Sort by" className="h-8 w-auto gap-1.5 max-md:h-10 max-md:flex-1 border-rule-strong bg-paper-raised px-3 text-sm font-semibold">
                <SelectValue>{sortLabels[sort]}</SelectValue>
              </SelectTrigger>
              <SelectContent align="end">
                {SORT_MODES.map((mode) => (
                  <SelectItem key={mode} value={mode}>
                    {sortLabels[mode]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <SearchFiltersSheet filters={filters} onChange={setFilters} onClear={handleClear} loggedIn={isLoggedIn} total={error || (isFetching && !isFetchingNextPage) ? null : totalCount} />
        </div>

        <div className="empty:hidden [&:not(:empty)]:mb-3">
          <ActiveFilterChips filters={filters} onChange={setFilters} onClear={handleClear} />
        </div>

        {showSkeleton ? (
          <div className="grid gap-3">
            {Array.from({ length: 8 }).map((_, i) => (
              <BillCardSkeleton key={i} />
            ))}
          </div>
        ) : error ? (
          <div role="alert" className="py-12">
            <h2 className="font-display text-xl font-bold leading-[26px]">We could not load the bills</h2>
            <p className="mb-4 mt-1 text-[15px] leading-[23px]">Check your connection and try again.</p>
            <Button variant="outline" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        ) : bills.length === 0 ? (
          <NothingFound
            query={debouncedQuery.trim()}
            filtered={activeFilterCount(filters) > 0}
            committees={filters.committees.length}
            onClearSearch={() => setFilters({ ...filters, q: '' })}
            onClearFilters={() => setFilters({ ...DEFAULT_FILTERS, q: filters.q })}
          />
        ) : (
          // Keyed by result set, so a new set fades in as one.
          <ul key={resultSetKey} className={cn('grid gap-3', !listRises && APPEAR)}>
            {bills.map((bill, i) => (
              <li key={bill.id} className={cn(listRises && RISE_IN)} style={listRises ? riseDelay(2 + i) : undefined}>
                <BillSearchCard bill={bill} query={debouncedQuery} onCardClick={handleCardClick} showYear={filters.years.length !== 1} />
              </li>
            ))}
          </ul>
        )}

        <div ref={sentinelRef} aria-hidden="true" className="h-1" />

        {hasNextPage && !showSkeleton && (
          <div className="py-6 text-center">
            <Button variant="outline" onClick={() => fetchNextPage()} disabled={isFetchingNextPage}>
              Load more
            </Button>
          </div>
        )}
        {!showSkeleton && <MadeBy />}
      </div>

      {/* Back to the search bar once the hero has scrolled out of reach. */}
      <ScrollToTopButton label="Scroll back to search" />

      {/* The board's own dialog, reused rather than reimplemented — BillsProvider
          wraps the whole app, so it works here. It degrades for logged-out
          visitors: the testimony and contact CTAs become login prompts.
          canTrack adds the Track button the board's own copy doesn't need: a
          bill opened from here may not be tracked yet. */}
      <UrlBillDetailsDialog
        seed={openBill ? ({ ...openBill, current_bill_status: openBill.bill_status } as unknown as Bill) : null}
        canTrack={!!openBill}
        isTracked={openBill?.is_tracked ?? false}
      />
    </div>
  );
}

function NothingFound({
  query,
  filtered,
  committees,
  onClearSearch,
  onClearFilters,
}: {
  query: string;
  filtered: boolean;
  committees: number;
  onClearSearch: () => void;
  onClearFilters: () => void;
}) {
  return (
    <div className={cn('py-12', APPEAR)}>
      <h2 className="font-display text-xl font-bold leading-[26px]">
        {query ? <>No bills match &ldquo;{query}&rdquo;</> : 'No bills match these filters'}
      </h2>
      <p className="mb-4 mt-1 text-[15px] leading-[23px]">
        {committees > 0 && !query
          ? `None were referred to ${committees === 1 ? 'this committee' : 'these committees'} in the sessions you picked.`
          : query
            ? `Try one broader word, such as \u201cfarm\u201d or \u201cwater\u201d, or a bill number like HB 1427.${filtered ? ' Your filters may also be hiding matches.' : ''}`
            : 'Take one off to see more bills.'}
      </p>
      <div className="flex flex-wrap gap-3">
        {query && (
          <Button variant="outline" onClick={onClearSearch}>
            Clear search
          </Button>
        )}
        {filtered && (
          <Button variant="outline" onClick={onClearFilters}>
            Clear filters
          </Button>
        )}
      </div>
    </div>
  );
}
