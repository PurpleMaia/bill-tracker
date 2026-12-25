'use client';

import { ListFilter } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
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
 * Mobile-only wrapper: the same rail, slid in from the left on demand. Filters
 * apply as they are picked, so the button at the bottom only closes the sheet;
 * it stays in view and counts what is left.
 */
export function SearchFiltersSheet({ filters, onChange, onClear, loggedIn, total }: SearchFiltersSheetProps) {
  const count = activeFilterCount(filters);

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline" size="xs" className="px-3 text-sm max-md:h-10 md:hidden">
          <ListFilter aria-hidden="true" />
          Filters{count > 0 && ` (${count})`}
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="flex w-[86vw] max-w-[340px] flex-col gap-0 p-0 data-[state=open]:duration-300">
        <SheetHeader className="px-5 pb-3 pt-5 text-left">
          <SheetTitle>Filter bills</SheetTitle>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-1">
          <SearchFilterRail
            filters={filters}
            onChange={onChange}
            onClear={onClear}
            loggedIn={loggedIn}
          />
        </div>
        <div className="border-t border-rule px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
          <SheetClose asChild>
            <Button className="h-11 w-full">
              {total === null ? 'Show bills' : `Show ${total.toLocaleString()} ${total === 1 ? 'bill' : 'bills'}`}
            </Button>
          </SheetClose>
        </div>
      </SheetContent>
    </Sheet>
  );
}
