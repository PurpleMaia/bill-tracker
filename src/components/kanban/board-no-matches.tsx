'use client';

import { Button } from '@/components/ui/button';
import { useKanbanBoard } from '@/hooks/contexts/kanban-board-context';
import { APPEAR } from '@/lib/core/motion';
import { cn } from '@/lib/core/utils';

/**
 * A search or filter hides every bill: say so, with the way back, rather than
 * leave a page that looks as if the bills were gone. `withStatus` where the
 * Status filter applies (the spreadsheet).
 */
export function BoardNoMatches({ withStatus = false }: { withStatus?: boolean }) {
  const { searchQuery, setSearchQuery, selectedTagIds, setSelectedTagIds, selectedYears, setSelectedYears, newOnlyIds, setNewOnlyIds, deadFilter, setDeadFilter } = useKanbanBoard();
  const query = searchQuery.trim();
  const filteredBy =
    selectedTagIds.length > 0 || selectedYears.length > 0 || newOnlyIds !== null || (withStatus && deadFilter !== 'all');
  return (
    <div className={cn('flex min-h-0 flex-1 flex-col items-center justify-center px-6 pb-16 text-center', APPEAR)} role="status">
      <h2 className="max-w-full break-words font-display text-xl font-bold leading-[26px]">
        {query ? <>No bills match &ldquo;{query}&rdquo;</> : 'No bills match these filters'}
      </h2>
      <p className="mt-1 max-w-md text-[15px] leading-[23px]">
        {query && filteredBy ? 'Your filters may also be hiding matches. ' : ''}
        Your bills are all still here.
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-3">
        {query && <Button variant="outline" onClick={() => setSearchQuery('')}>Clear search</Button>}
        {filteredBy && (
          <Button
            variant="outline"
            onClick={() => {
              setSelectedTagIds([]);
              setSelectedYears([]);
              setNewOnlyIds(null);
              if (withStatus) setDeadFilter('all');
            }}
          >
            Clear filters
          </Button>
        )}
      </div>
    </div>
  );
}
