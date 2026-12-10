'use client';

import { CalendarClock, Check, FilePlus2, PenLine } from 'lucide-react';
import { cn } from '@/lib/core/utils';
import { FilterPillCount, filterPillClassName } from '@/components/take-action/filter-pill';
import type { TestimoniesFilter } from './testimonies-view';

const TABS = [
  { key: 'hearings', label: 'Hearings', icon: CalendarClock },
  { key: 'toWrite', label: 'To write', icon: FilePlus2 },
  { key: 'drafts', label: 'Drafts', icon: PenLine },
  { key: 'submitted', label: 'Submitted', icon: Check },
] as const;

/**
 * Hearings / To write / Drafts / Submitted filter for the Testimony tab of Take Action —
 * pills with live counts (null while loading) from the view. Like Contact
 * Legislators, they switch the list in place (the view owns the filter), so
 * only the list re-animates. Lives in the page body; the header holds the
 * Testimony / Contact Legislators tabs.
 */
export function TestimonyFilterTabs({
  filter,
  onSelect,
  counts,
  className,
}: {
  filter: TestimoniesFilter;
  onSelect: (filter: TestimoniesFilter) => void;
  counts: Record<TestimoniesFilter, number> | null;
  className?: string;
}) {

  return (
    <nav aria-label="Filter testimonies" data-page-tour="testimony-pills" className={cn('flex flex-wrap gap-1.5', className)}>
      {TABS.map(({ key, label, icon: Icon }) => {
        const active = filter === key;
        return (
          <button
            key={key}
            type="button"
            onClick={() => onSelect(key)}
            aria-pressed={active}
            className={filterPillClassName(active)}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
            {counts !== null && <FilterPillCount active={active} count={counts[key]} />}
          </button>
        );
      })}
    </nav>
  );
}
