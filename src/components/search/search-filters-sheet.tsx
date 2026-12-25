'use client';

import { useState } from 'react';
import { Title } from '@radix-ui/react-dialog';
import { ListFilter } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SwipeSheet } from '@/components/ui/swipe-sheet';
import { SearchFilterRail } from './search-filter-rail';
import { activeFilterCount, type SearchFilters } from '@/lib/bills/search-params';

interface SearchFiltersSheetProps {
  filters: SearchFilters;
  onChange: (next: SearchFilters) => void;
  onClear: () => void;
  loggedIn: boolean;
  /** Bills matching now; null while they load. */
  total: number | null;
}

/**
 * Phones only: the same controls as the rail, in the sheet bill details uses,
 * so it closes the same way. Filters apply as they are picked, so the button at
 * the bottom only closes it; it stays in view and counts what is left.
 */
export function SearchFiltersSheet({ filters, onChange, onClear, loggedIn, total }: SearchFiltersSheetProps) {
  const [open, setOpen] = useState(false);
  const count = activeFilterCount(filters);
  const close = () => setOpen(false);

  return (
    <>
      <Button
        variant="outline"
        size="xs"
        className="px-3 text-sm max-md:h-10 md:hidden"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <ListFilter aria-hidden="true" />
        Filters{count > 0 && ` (${count})`}
      </Button>
      <SwipeSheet
        open={open}
        onClose={close}
        header={
          <div className="border-b border-rule px-4 pb-3 pt-7">
            <Title className="font-display text-xl font-extrabold leading-[26px] tracking-[-0.01em]">Filter bills</Title>
          </div>
        }
      >
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6 pt-4">
          <SearchFilterRail filters={filters} onChange={onChange} onClear={onClear} loggedIn={loggedIn} />
        </div>
        <div className="border-t border-rule px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
          <Button className="h-11 w-full" onClick={close}>
            {total === null ? 'Show bills' : `Show ${total.toLocaleString()} ${total === 1 ? 'bill' : 'bills'}`}
          </Button>
        </div>
      </SwipeSheet>
    </>
  );
}
