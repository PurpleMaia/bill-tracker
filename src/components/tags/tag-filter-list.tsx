'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Title } from '@radix-ui/react-dialog';
import { Filter, SlidersHorizontal } from 'lucide-react';
import { Segments } from '@/components/search/search-filter-rail';
import { SwipeSheet } from '@/components/ui/swipe-sheet';
import { filterBills } from '@/lib/bills/bill-filters';
import { useKanbanBoard } from '@/hooks/contexts/kanban-board-context';
import { OptionToggle, TagToggle } from './tag-chip';
import { cn } from '@/lib/core/utils';
import type { Tag } from '@/types/legislation';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useNewBills } from '@/hooks/bills/use-new-bills';
import { useBills } from '@/hooks/contexts/bills-context';

const LINK = 'text-sm font-semibold text-ulu underline decoration-1 underline-offset-[3px] hover:decoration-2';

interface TagFilterListProps {
  tags: Tag[];
  loadingTags: boolean;
  /** Opens the Tags dialog (owned by the header). Org admins only. */
  onManageTags?: () => void;
  /**
   * Phones: a sliders-icon button that opens a sheet. It also leads to Manage
   * tags, which has its own toolbar button on laptops.
   */
  merged?: boolean;
  selectedTagIds: string[];
  onTagToggle: (tagId: string) => void;
  selectedYears: number[];
  onYearToggle: (year: number) => void;
  deadFilter: 'all' | 'dead' | 'alive';
  onDeadFilterChange: (value: 'all' | 'dead' | 'alive') => void;
  onClearFilters: () => void;
  /** Whether to show the dead/alive status filter (spreadsheet view only). */
  showStatusFilter?: boolean;
  /** Whether to show the archived toggle (logged-in users only). */
  showArchivedFilter?: boolean;
  showArchived: boolean;
  onShowArchivedChange: () => void;
  /**
   * Phones: the board search lives at the top of this panel (Trello-style)
   * instead of in the header. Pass the input here.
   */
  searchSlot?: React.ReactNode;
  /** A search is active — counted in the badge, since the box is tucked away. */
  searchActive?: boolean;
  /** Extra classes for the Filters trigger. */
  triggerClassName?: string;
}

export function TagFilterList({
  tags,
  loadingTags,
  onManageTags,
  merged = false,
  selectedTagIds,
  onTagToggle,
  selectedYears,
  onYearToggle,
  deadFilter,
  onDeadFilterChange,
  onClearFilters,
  showStatusFilter = false,
  showArchivedFilter = false,
  showArchived,
  onShowArchivedChange,
  searchSlot,
  searchActive = false,
  triggerClassName,
}: TagFilterListProps) {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const { activeTenant } = useAuth();
  const { bills } = useBills();
  const { searchQuery, newOnlyIds } = useKanbanBoard();
  const { newIds, newOnly, toggleNewOnly } = useNewBills();

  const canManageTags = activeTenant?.orgRole === 'admin' && !!onManageTags;

  const openTags = () => {
    setPopoverOpen(false);
    onManageTags?.();
  };
  // Tags belong to an org; one without any only matters to who can add them.
  // Another org's board has that org's tags, whoever is looking.
  const showTagsSection = tags.length > 0 || (!!activeTenant && (loadingTags || canManageTags));

  // Extract unique years from bills
  const availableYears = React.useMemo(() => {
    const years = bills
      .map(bill => bill.year)
      .filter((year): year is number => year !== null && year !== undefined);
    return Array.from(new Set(years)).sort((a, b) => b - a); // Sort descending (newest first)
  }, [bills]);

  const archivedActive = showArchivedFilter && showArchived;
  const totalFiltersCount =
    selectedTagIds.length +
    selectedYears.length +
    (showStatusFilter && deadFilter !== 'all' ? 1 : 0) +
    (archivedActive ? 1 : 0) +
    (searchActive ? 1 : 0) +
    // Laptops have a button of its own for it, which shows when it is on.
    (merged && newOnly ? 1 : 0);

  const shown = popoverOpen && merged
    ? filterBills(bills, { searchQuery, selectedTagIds, selectedYears, deadFilter: showStatusFilter ? deadFilter : 'all', newOnlyIds }).length
    : 0;

  const handleClearAll = () => {
    onClearFilters();
    if (archivedActive) {
      onShowArchivedChange();
    }
  };

  const trigger = (
    <Button
      // Phones: a solid icon button, so the row has room for the org's name.
      variant={merged ? 'default' : 'outline'}
      aria-label={totalFiltersCount > 0 ? `Filters, ${totalFiltersCount} on` : 'Filters'}
      className={cn('shrink-0 gap-1.5 [&_svg]:size-[18px]', !merged && 'gap-2 bg-paper-raised', triggerClassName)}
      {...(merged && { 'aria-haspopup': 'dialog' as const, 'aria-expanded': popoverOpen, onClick: () => setPopoverOpen(true) })}
    >
      {merged ? <SlidersHorizontal /> : <><Filter /> Filters</>}
      {totalFiltersCount > 0 && <span className="font-bold tabular-nums">{merged ? totalFiltersCount : `(${totalFiltersCount})`}</span>}
    </Button>
  );

  const clear = totalFiltersCount > 0 && (
    <button type="button" onClick={handleClearAll} className={cn(LINK, 'max-md:py-2')}>Clear all</button>
  );

  const body = (
    <div className="space-y-5 md:space-y-4">
      {searchSlot}

      {merged && (newIds.size > 0 || newOnly) && (
        <label className="flex cursor-pointer items-center justify-between gap-3 text-sm font-bold">
          Only bills with new updates{newIds.size > 0 && ` (${newIds.size})`}
          <Switch checked={newOnly} onCheckedChange={toggleNewOnly} />
        </label>
      )}

      {showStatusFilter && (
        <Segments
          legend="Status"
          name="status"
          options={[
            { value: 'all', label: 'All' },
            { value: 'alive', label: 'Active' },
            { value: 'dead', label: 'Failed' },
          ]}
          selected={[deadFilter]}
          onToggle={(value) => onDeadFilterChange(value as 'all' | 'dead' | 'alive')}
        />
      )}

      {/* With every bill in one session there is nothing to choose. */}
      {(availableYears.length > 1 || selectedYears.length > 0) && (
        <fieldset>
          <legend className="mb-1.5 text-sm font-bold">Session</legend>
          <div className="flex flex-wrap gap-1.5">
            {availableYears.map((year) => (
              <OptionToggle key={year} selected={selectedYears.includes(year)} onToggle={() => onYearToggle(year)}>{year}</OptionToggle>
            ))}
          </div>
        </fieldset>
      )}

      {showTagsSection && (
        <section aria-label="Tags">
          <div className="mb-1.5 flex items-center justify-between">
            <h4 className="text-sm font-bold">Tags</h4>
            {/* Laptops have the button in the toolbar. */}
            {canManageTags && (merged || tags.length === 0) && !loadingTags && (
              <button type="button" onClick={openTags} className={cn(LINK, 'max-md:py-2')}>{tags.length === 0 ? 'Add tags' : 'Manage tags'}</button>
            )}
          </div>
          {loadingTags ? (
            <p className="text-sm text-muted-foreground">Loading tags…</p>
          ) : tags.length === 0 ? (
            <p className="text-sm text-muted-foreground">No tags yet.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5 md:max-h-[200px] md:overflow-y-auto">
              {tags.map((tag) => (
                <TagToggle key={tag.id} tag={tag} selected={selectedTagIds.includes(tag.id)} onToggle={() => onTagToggle(tag.id)} />
              ))}
            </div>
          )}
        </section>
      )}

      {showArchivedFilter && (
        <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-rule pt-4 text-sm font-bold md:pt-3">
          Include archived bills and past sessions
          <Switch checked={showArchived} onCheckedChange={onShowArchivedChange} />
        </label>
      )}
    </div>
  );

  // Phones: the same sheet as bill details and the Find Bills filters.
  if (merged) {
    const close = () => setPopoverOpen(false);
    return (
      <>
        {trigger}
        <SwipeSheet
          open={popoverOpen}
          onClose={close}
          header={
            <div className="flex items-center justify-between border-b border-rule px-4 pb-3 pt-7">
              <Title className="font-display text-xl font-extrabold leading-[26px] tracking-[-0.01em]">Filter bills</Title>
              {clear}
            </div>
          }
        >
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6 pt-4">{body}</div>
          <div className="border-t border-rule px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
            <Button className="h-11 w-full" onClick={close}>Show {shown} {shown === 1 ? 'bill' : 'bills'}</Button>
          </div>
        </SwipeSheet>
      </>
    );
  }

  return (
    <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent className="w-[23rem] p-4" align="start">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-[17px] font-extrabold leading-6 tracking-[-0.01em]">Filter bills</h3>
          {clear}
        </div>
        {body}
      </PopoverContent>
    </Popover>
  );
}
