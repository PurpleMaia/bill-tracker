'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ChevronLeft, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { UrlBillDetailsDialog } from '@/components/kanban/url-bill-details-dialog';
import { ActiveFilterChips } from './active-filter-chips';
import { BillSearchCard } from './bill-search-card';
import { SearchFilterRail } from './search-filter-rail';
import { SearchFiltersSheet } from './search-filters-sheet';
import { SearchIntro } from './search-intro';
import { RecommendedBills, SHOW_BUTTON } from '@/components/recommendations/recommended-bills';
import { TrackButton } from './track-button';
import { ScrollToTopButton } from '@/components/main/scroll-to-top-button';
import { useBillSearch } from '@/hooks/use-bill-search';
import { useAiPreference } from '@/hooks/use-ai-preference';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useTrack } from '@/hooks/use-track';
import { useBillDialogParam } from '@/hooks/use-bill-dialog-param';
import { useIsMobile } from '@/hooks/use-mobile';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useRecommendationsHidden } from '@/hooks/use-recommendations-hidden';
import type { BillSearchResult } from '@/types/legislation';
import { hasNonBillParams } from '@/lib/bills/bill-dialog-url';
import {
  DEFAULT_FILTERS,
  parseSearchParams,
  resolveSortMode,
  SEARCH_PAGE_SIZE,
  activeFilterCount,
  type SearchFilters,
  type SortMode,
} from '@/lib/bills/search-params';
import { loadSearchFilters, saveSearchFilters } from '@/lib/bills/search-filter-storage';
import { SESSION_YEARS } from '@/lib/bills/session-years';
import { cn } from '@/lib/core/utils';
import { RISE_IN, riseDelay } from '@/lib/core/motion';

const SORT_LABELS: Record<SortMode, string> = { relevance: 'Relevance', title: 'Title A–Z' };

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
  // "Has a plain-language summary" means nothing to someone who turned AI
  // off (they never see summaries), so their saved filter is ignored, not lost.
  const { canView: aiCanView } = useAiPreference();
  const viewFilters = aiCanView || !filters.aiSummarized ? filters : { ...filters, aiSummarized: false };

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
  } = useBillSearch(viewFilters, activeTenant?.tenantId);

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
  // wheel/trackpad works anywhere on the page. The side columns are sticky and
  // sized to the visible part of <main>.
  const [scrollEl, setScrollEl] = useState<HTMLElement | null>(null);
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);

  const handleClear = useCallback(() => setFilters(DEFAULT_FILTERS), []);
  const handleCardClick = useCallback((billId: string) => openBillDialog(billId), [openBillDialog]);
  // A recommended bill may not be in the loaded search pages, so remember it:
  // the dialog's Track slot is built from whichever list holds the open bill.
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
    const main = resultsRef.current?.closest('main') ?? null;
    setScrollEl(main);
    if (!main) return;
    const measure = () => setViewportHeight(main.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(main);
    return () => observer.disconnect();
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
    viewFilters.aiSummarized,
    filters.sort,
  ]);

  const hasQuery = filters.q.trim().length > 0;
  // Recommendations only on the untouched page; a search or filter means the
  // user is looking for something specific.
  const showRecommendations = !hasQuery && activeFilterCount(viewFilters) === 0;
  // Viewer collapsed the recommendations (remembered per browser).
  const [recsHidden, setRecsHidden] = useRecommendationsHidden();
  // Phones: Show pressed during a search/filter keeps it open until the page resets.
  const [recsOpenedWhileSearching, setRecsOpenedWhileSearching] = useState(false);
  useEffect(() => {
    if (showRecommendations) setRecsOpenedWhileSearching(false);
  }, [showRecommendations]);
  // The full placeholder runs past a phone-width input; phones get the short one.
  const isMobile = useIsMobile();
  // Exactly one recommendations variant is mounted: the side panel at lg+ (1024px),
  // the inline section below. Undefined until mounted, so neither renders first.
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  // The dialog takes only a bill id; the Track control needs the bill number for
  // its label and toasts, so resolve the open row from the loaded results.
  const openBill = openBillId
    ? (bills.find((b) => b.id === openBillId) ??
      (openedRecommendation?.id === openBillId ? openedRecommendation : undefined))
    : undefined;

  const searchInput = (
    <>
      <label htmlFor="bill-search" className="sr-only">
        Search bills by number, title, or description
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />        
        <Input
          id="bill-search"
          type="text"
          role="searchbox"
          placeholder={isMobile ? 'Bill number, title, or keyword' : 'Search bill number, title, or text…'}
          value={filters.q}
          onChange={(e) => setFilters({ ...filters, q: e.target.value })}
          className="h-11 pl-9 pr-9"
        />
        {hasQuery && (
          <button
            type="button"
            onClick={() => setFilters({ ...filters, q: '' })}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </>
  );

  // Side columns show only at lg+, where the page padding is md:py-6 (24px top
  // and bottom); they fill exactly the visible height of <main>.
  const sideColumnStyle = viewportHeight ? { height: viewportHeight - 64 } : undefined;

  return (
    <div className="mx-auto flex w-full max-w-7xl items-start gap-6 px-4 py-5 sm:px-6 md:px-8 md:py-8 lg:gap-8">
      {/* Filter rail only at xl: between lg and xl the recommendations panel takes
          the side column and filters stay in the Filters sheet. Sticky, so it
          stays put while the page scrolls; only it scrolls if taller than the screen. */}
      <aside className="sticky top-8 hidden w-60 shrink-0 xl:block" style={sideColumnStyle}>
        <div className="h-full min-h-0 overflow-y-auto pr-2">
          <SearchFilterRail
            filters={viewFilters}
            onChange={setFilters}
            onClear={handleClear}
            loggedIn={isLoggedIn}
          />
        </div>
      </aside>

      <div className="relative min-w-0 flex-1">
        {/* The hero, meta row, and results flow with the page scroll, so the CTA
            scrolls away with everything else. The scroll-to-top button brings it back. */}
        <div ref={resultsRef}>
          <div className={cn('mb-6', RISE_IN)}>
            <SearchIntro
              onSuggestionClick={(term) => setFilters({ ...filters, q: term })}
              sessionYears={SESSION_YEARS}
              showSuggestions={!hasQuery}
            >
              {searchInput}
            </SearchIntro>

            {/* Phones/tablets: recommendations sit above the count/sort bar, which
                governs only the full results below. Laptops and up get the side
                panel instead (see the right-hand aside). */}
            {/* Always offered on phones, like the desktop panel. While searching
                or filtering it starts collapsed (unless the viewer opened it),
                so it doesn't push the results down. */}
            {isDesktop === false && (
              <div>
                <div className="mt-6">
                  <RecommendedBills
                    variant="inline"
                    onOpenBill={handleRecommendationOpen}
                    hidden={recsHidden || (!showRecommendations && !recsOpenedWhileSearching)}
                    onHiddenChange={(hide) => {
                      setRecsHidden(hide);
                      setRecsOpenedWhileSearching(!hide);
                    }}
                  />
                </div>
                <h2 className="mt-6 text-sm font-semibold">All bills</h2>
              </div>
            )}

            <div className="mt-3 flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <p className="text-sm text-muted-foreground" aria-live="polite">
                  {isLoading ? (
                    'Searching…'
                  ) : (
                    <>
                      <span className="font-medium text-foreground">
                        {totalCount.toLocaleString()}
                      </span>{' '}
                      {totalCount === 1 ? 'bill' : 'bills'}
                    </>
                  )}
                </p>
                {/* Shows the effective order ('auto' resolved); picking one
                    pins it explicitly so it no longer follows the auto rule.
                    While 'auto', the value is a key no item has, so picking
                    the option already shown still fires onValueChange and pins it. */}
                <Select
                  value={filters.sort === 'auto' ? `auto:${resolveSortMode(filters)}` : filters.sort}
                  onValueChange={(sort) => setFilters({ ...filters, sort: sort as SortMode })}
                >
                  <SelectTrigger
                    aria-label="Sort results"
                    className="h-8 w-auto gap-1.5 border-none bg-transparent px-2 text-xs text-muted-foreground shadow-none hover:text-foreground"
                  >
                    <SelectValue>{SORT_LABELS[resolveSortMode(filters)]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {(['relevance', 'title'] as const).map((mode) => (
                      <SelectItem key={mode} value={mode} className="text-xs">
                        {SORT_LABELS[mode]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {/* Desktop with the side column hidden: bring it back from here. */}
              {isDesktop && recsHidden && (
                <Button
                  size="sm"
                  className={cn(SHOW_BUTTON, 'ml-auto h-8 px-2.5 text-xs font-semibold')}
                  onClick={() => setRecsHidden(false)}
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Show recommendations
                </Button>
              )}
              <SearchFiltersSheet
                filters={viewFilters}
                onChange={setFilters}
                onClear={handleClear}
                loggedIn={isLoggedIn}
              />
            </div>

            <div className="empty:hidden [&:not(:empty)]:mt-2.5">
              <ActiveFilterChips filters={viewFilters} onChange={setFilters} onClear={handleClear} />
            </div>
          </div>

          {error && (
            <div className="rounded-md border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive">
              Could not load bills: {error.message}
            </div>
          )}

          {isLoading ? (
            <div className="space-y-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-28 w-full" />
              ))}
            </div>
          ) : !error && filters.committees.length > 0 && totalCount === 0 ? (
            <div className={cn('py-16 text-center', RISE_IN)}>
              <p className="text-sm font-medium">
                No matching bills were referred to{' '}
                {filters.committees.length === 1 ? 'this committee' : 'these committees'}.
              </p>
              <Button variant="outline" size="sm" className="mt-4" onClick={handleClear}>
                Clear filters
              </Button>
            </div>
          ) : bills.length === 0 ? (
            <div className={cn('py-16 text-center', RISE_IN)}>
              <p className="text-sm font-medium">No bills found</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Try a different search term or clear your filters.
              </p>
              <Button variant="outline" size="sm" className="mt-4" onClick={handleClear}>
                Clear filters
              </Button>
            </div>
          ) : (
            // Keyed by result set: a new filter set remounts every card so the
            // whole list cascades in, even bills that were already showing.
            <ul key={resultSetKey} className="space-y-4">
              {bills.map((bill, i) => (
                <li
                  key={bill.id}
                  // Stagger restarts per page, so an appended page cascades in
                  // from its own first card instead of all landing at the cap.
                  // Stable keys mean cards already shown never replay.
                  className={RISE_IN}
                  style={riseDelay(i % SEARCH_PAGE_SIZE)}
                >
                  <BillSearchCard
                    bill={bill}
                    query={debouncedQuery}
                    onCardClick={handleCardClick}
                  />
                </li>
              ))}
            </ul>
          )}

          <div ref={sentinelRef} aria-hidden="true" className="h-1" />

          {hasNextPage && (
            <div className="py-6 text-center">
              <Button
                variant="outline"
                onClick={() => fetchNextPage()}
                disabled={isFetchingNextPage}
                className="min-h-[44px]"
              >
                {isFetchingNextPage ? 'Loading…' : 'Load more'}
              </Button>
            </div>
          )}
        </div>

      </div>

      {/* Laptops and up: recommendations get their own column so the main list
          stays purely search results. Stays visible while searching, since it
          no longer pushes results down. Not scrollable: it shows what fits the
          screen height and Refresh moves to the next set. */}
      {/* Always mounted so hiding can slide: the column's width (and the gap
          before it, cancelled by a matching negative margin) eases to zero and
          the results widen into the space; Show eases it back. The inner box
          keeps the full w-80 so the panel never reflows mid-slide. */}
      <aside
        aria-hidden={recsHidden || undefined}
        className={cn(
          'sticky top-8 hidden shrink-0 overflow-hidden lg:block',
          'transition-[width,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
          recsHidden ? 'w-0 lg:-ml-8' : 'w-80',
        )}
        style={sideColumnStyle}
      >
        <div className="h-full min-h-0 w-80">
          {isDesktop && !recsHidden && (
            <RecommendedBills
              variant="panel"
              onOpenBill={handleRecommendationOpen}
              onHiddenChange={setRecsHidden}
            />
          )}
        </div>
      </aside>

      {/* Back to the search bar once the hero has scrolled out of reach. */}
      <ScrollToTopButton label="Scroll back to search" />

      {/* The board's own dialog, reused rather than reimplemented — BillsProvider
          wraps the whole app, so it works here. It degrades for logged-out
          visitors: the testimony and contact CTAs become login prompts.
          trackSlot adds the Track control the board's own copy doesn't need:
          a bill opened from search may not be tracked yet. */}
      <UrlBillDetailsDialog
        isTracked={openBill?.is_tracked ?? false}
        trackSlot={
          openBill ? (
            <TrackButton
              billId={openBill.id}
              billNumber={openBill.bill_number}
              initialTracked={openBill.is_tracked}
            />
          ) : undefined
        }
      />
    </div>
  );
}
