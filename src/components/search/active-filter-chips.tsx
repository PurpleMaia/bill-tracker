'use client';

import { X } from 'lucide-react';
import { stageLabel } from '@/lib/bills/kanban-columns';
import { cn } from '@/lib/core/utils';
import { useLegislatorOptions } from '@/hooks/use-legislator-options';
import { useCommitteeNames } from '@/hooks/contexts/committee-names-context';
import { DEFAULT_FILTERS, type SearchFilters } from '@/lib/bills/search-params';

interface Chip {
  key: string;
  label: string;
  onRemove: () => void;
  /** Keep the label's own casing (names, committee codes) instead of capitalizing. */
  keepCase?: boolean;
}

interface ActiveFilterChipsProps {
  filters: SearchFilters;
  onChange: (next: SearchFilters) => void;
  onClear: () => void;
}

/**
 * Removable chips for every non-default filter, shown under the search bar.
 *
 * The rail already holds these controls, but on mobile it's behind a sheet and on
 * desktop the Stage list is scrolled — either way a filter can be applied without
 * being visible. The chips make the active set legible and dismissable from where
 * the user is already looking.
 */
export function ActiveFilterChips({ filters, onChange, onClear }: ActiveFilterChipsProps) {
  const { data: legislators } = useLegislatorOptions();
  const committeeNames = useCommitteeNames();
  const chips: Chip[] = [];

  // Year is the one filter with a non-empty default ([2026]), so a chip appears
  // whenever the selection differs from it — including when it's been emptied.
  const defaultYears = [...DEFAULT_FILTERS.years].sort((a, b) => a - b);
  const currentYears = [...filters.years].sort((a, b) => a - b);
  const yearsDiffer = JSON.stringify(currentYears) !== JSON.stringify(defaultYears);

  if (yearsDiffer) {
    if (filters.years.length === 0) {
      chips.push({
        key: 'years-all',
        label: 'all sessions',
        onRemove: () => onChange({ ...filters, years: DEFAULT_FILTERS.years }),
      });
    } else {
      for (const year of currentYears) {
        chips.push({
          key: `year-${year}`,
          label: String(year),
          onRemove: () => onChange({ ...filters, years: filters.years.filter((y) => y !== year) }),
        });
      }
    }
  }

  for (const chamber of filters.chambers) {
    chips.push({
      key: `chamber-${chamber}`,
      label: chamber,
      onRemove: () =>
        onChange({ ...filters, chambers: filters.chambers.filter((c) => c !== chamber) }),
    });
  }

  if (filters.deadFilter !== DEFAULT_FILTERS.deadFilter) {
    chips.push({
      key: 'dead',
      label: filters.deadFilter === 'alive' ? 'active only' : 'failed only',
      onRemove: () => onChange({ ...filters, deadFilter: DEFAULT_FILTERS.deadFilter }),
    });
  }

  if (filters.trackedFilter !== DEFAULT_FILTERS.trackedFilter) {
    chips.push({
      key: 'tracked',
      label: filters.trackedFilter === 'tracked' ? 'tracked' : 'not tracked',
      onRemove: () => onChange({ ...filters, trackedFilter: DEFAULT_FILTERS.trackedFilter }),
    });
  }

  if (filters.companionOnly) {
    chips.push({
      key: 'companion',
      label: 'Has a companion',
      keepCase: true,
      onRemove: () => onChange({ ...filters, companionOnly: false }),
    });
  }

  if (filters.fiscalOnly) {
    chips.push({
      key: 'fiscal',
      label: 'fiscal',
      onRemove: () => onChange({ ...filters, fiscalOnly: false }),
    });
  }

  for (const stage of filters.stages) {
    chips.push({
      key: `stage-${stage}`,
      label: stageLabel(stage),
      onRemove: () => onChange({ ...filters, stages: filters.stages.filter((s) => s !== stage) }),
    });
  }

  // Until options load (or if the id isn't in them) fall back to a generic
  // label so the chip is still visible and removable.
  // One chip per picked legislator, each removable on its own (like stages).
  for (const id of filters.introducerIds) {
    const o = legislators?.find((l) => l.id === id);
    chips.push({
      key: `introducer-${id}`,
      label: o ? `Introduced by ${o.lastName}` : 'Introduced by legislator',
      onRemove: () =>
        onChange({ ...filters, introducerIds: filters.introducerIds.filter((v) => v !== id) }),
      keepCase: true,
    });
  }

  for (const code of filters.committees) {
    const name = committeeNames[code];
    chips.push({
      key: `committee-${code}`,
      label: name ? `Referred to ${name} (${code})` : `Referred to ${code}`,
      onRemove: () =>
        onChange({ ...filters, committees: filters.committees.filter((c) => c !== code) }),
      keepCase: true,
    });
  }

  if (chips.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          onClick={chip.onRemove}
          aria-label={`Remove ${chip.label} filter`}
          className={cn(
            'inline-flex h-7 items-center gap-1 rounded-sm bg-paper-sunk px-2 text-[13px] font-semibold text-ink transition-colors duration-100 hover:bg-rule focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            !chip.keepCase && 'capitalize',
          )}
        >
          {chip.label}
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ))}
      {chips.length > 1 && (
        <button
          type="button"
          onClick={onClear}
          className="ml-1 rounded-sm text-sm font-semibold text-ulu underline decoration-1 underline-offset-[3px] hover:decoration-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Clear all
        </button>
      )}
    </div>
  );
}
