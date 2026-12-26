'use client';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/core/utils';
import { tagStyle } from '@/lib/tags/tag-colors';
import { X } from 'lucide-react';
import type { Tag } from '@/types/legislation';

interface FilterChipsRowProps {
  tags: Tag[];
  selectedTagIds: string[];
  onTagToggle: (tagId: string) => void;
  selectedYears: number[];
  onYearToggle: (year: number) => void;
  deadFilter: 'all' | 'dead' | 'alive';
  onDeadFilterChange: (value: 'all' | 'dead' | 'alive') => void;
  showArchived: boolean;
  onShowArchivedChange: () => void;
  /** The "New" filter is on. Phones only: laptops show it in its own button. */
  newOnly: boolean;
  onNewOnlyChange: () => void;
  onClearAll: () => void;
}

function Chip({
  onRemove,
  removeLabel,
  className,
  style,
  children,
}: {
  onRemove: () => void;
  removeLabel: string;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onRemove}
      aria-label={removeLabel}
      style={style}
      className={cn(
        'inline-flex h-8 items-center rounded-sm border border-transparent px-2 text-[13px] font-semibold hover:opacity-80 md:h-7',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
    >
      {children}
      <X className="h-3 w-3 ml-1" aria-hidden="true" />
    </button>
  );
}

/**
 * Slim strip under the kanban header showing every active filter as a
 * dismissible chip, so board state stays visible without opening the popover.
 * Collapses (animated) when no filters are active.
 */
export function FilterChipsRow({
  tags,
  selectedTagIds,
  onTagToggle,
  selectedYears,
  onYearToggle,
  deadFilter,
  onDeadFilterChange,
  showArchived,
  onShowArchivedChange,
  newOnly,
  onNewOnlyChange,
  onClearAll,
}: FilterChipsRowProps) {
  const selectedTags = tags.filter((tag) => selectedTagIds.includes(tag.id));
  const others =
    selectedTags.length > 0 || selectedYears.length > 0 || deadFilter !== 'all' || showArchived;
  const hasFilters = others || newOnly;

  return (
    <div
      aria-hidden={!hasFilters}
      className={cn(
        'grid transition-[grid-template-rows] duration-150 ease-out motion-reduce:transition-none',
        hasFilters ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
        !others && 'md:grid-rows-[0fr]',
      )}
    >
      <div className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-1.5 px-4 py-2 border-t bg-muted/50">
          <span className="mr-1 text-[13px] font-semibold text-muted-foreground">
            Filtered by
          </span>

          {newOnly && (
            <Chip onRemove={onNewOnlyChange} removeLabel="Stop showing only new updates" className="bg-news text-white md:hidden">
              New updates
            </Chip>
          )}

          {selectedTags.map((tag) => (
            <Chip
              key={tag.id}
              onRemove={() => onTagToggle(tag.id)}
              removeLabel={`Remove ${tag.name} filter`}
              style={tagStyle(tag.color)}
            >
              {tag.name}
            </Chip>
          ))}

          {selectedYears.map((year) => (
            <Chip
              key={year}
              onRemove={() => onYearToggle(year)}
              removeLabel={`Remove ${year} filter`}
              className="bg-secondary text-secondary-foreground"
            >
              {year}
            </Chip>
          ))}

          {deadFilter !== 'all' && (
            <Chip
              onRemove={() => onDeadFilterChange('all')}
              removeLabel={`Remove ${deadFilter === 'dead' ? 'failed' : 'active'} bills filter`}
              className="bg-secondary text-secondary-foreground"
            >
              {deadFilter === 'dead' ? 'Failed bills' : 'Active bills'}
            </Chip>
          )}

          {showArchived && (
            <Chip
              onRemove={onShowArchivedChange}
              removeLabel="Stop including archived bills and past sessions"
              className="bg-secondary text-secondary-foreground"
            >
              Past sessions included
            </Chip>
          )}

          {hasFilters && (
            <Button
              variant="ghost"
              size="xs"
              onClick={onClearAll}
              className="px-2 text-muted-foreground"
            >
              Clear all
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
