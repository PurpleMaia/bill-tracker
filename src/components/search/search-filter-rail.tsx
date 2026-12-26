'use client';

import { useId, useState } from 'react';
import { ChevronRight, ChevronsUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { InfoHint } from '@/components/ui/info-hint';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/core/utils';
import { SIMPLIFIED_COLUMNS } from '@/lib/bills/kanban-columns';
import {
  DETAILED_STAGE_GROUPS,
  detailedChildIds,
  hasDetailedChildren,
} from '@/lib/bills/detailed-stages';
import { stageLabel } from '@/lib/bills/stage-labels';
import { useLegislatorOptions } from '@/hooks/use-legislator-options';
import { useCommitteeOptions } from '@/hooks/use-committee-options';
import { LegislatorCombobox } from './legislator-combobox';
import { CommitteeCombobox } from './committee-combobox';
import {
  activeFilterCount,
  LIVE_SESSION_YEARS,
  PAST_SESSION_YEARS,
  type Chamber,
  type DeadFilter,
  type SearchFilters,
  type TrackedFilter,
} from '@/lib/bills/search-params';

const YEARS = [...LIVE_SESSION_YEARS, ...PAST_SESSION_YEARS];

const TRACKED_OPTIONS: { value: TrackedFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'tracked', label: 'Tracked' },
  { value: 'untracked', label: 'Untracked' },
];

interface SearchFilterRailProps {
  filters: SearchFilters;
  onChange: (next: SearchFilters) => void;
  onClear: () => void;
  /** Tracked/not-tracked is user-scoped, so it is left out when logged out. */
  loggedIn: boolean;
}

/**
 * Filter controls, shared verbatim by the desktop rail and the mobile sheet so
 * the two can never drift. Uses real fieldset/legend + checkbox/radio elements,
 * which are keyboard-navigable and screen-reader-labeled by default.
 */
export function SearchFilterRail({ filters, onChange, onClear, loggedIn }: SearchFilterRailProps) {
  const toggleYear = (year: number) => {
    const years = filters.years.includes(year)
      ? filters.years.filter((y) => y !== year)
      : [...filters.years, year];
    onChange({ ...filters, years });
  };

  const picked = YEARS.filter((year) => filters.years.includes(year));
  const sessionText = picked.length === 0 ? 'Any session' : picked.length <= 2 ? picked.join(', ') : `${picked.length} sessions`;

  const toggleChamber = (chamber: Chamber) => {
    const chambers = filters.chambers.includes(chamber)
      ? filters.chambers.filter((c) => c !== chamber)
      : [...filters.chambers, chamber];
    onChange({ ...filters, chambers });
  };

  const toggleStage = (stageId: string) => {
    const stages = filters.stages.includes(stageId)
      ? filters.stages.filter((s) => s !== stageId)
      : [...filters.stages, stageId];
    onChange({ ...filters, stages });
  };

  // Which expandable stages are open. Seeded so a stage arrives open when it or
  // any of its detailed children is already selected — the case when the user
  // lands here from a board column's "+" link. Lazy initial state: computed once
  // from the incoming filters, then owned by the user's clicks.
  const [expandedStages, setExpandedStages] = useState<Set<string>>(() => {
    const open = new Set<string>();
    for (const stageId of Object.keys(DETAILED_STAGE_GROUPS)) {
      const children = detailedChildIds(stageId);
      if (
        filters.stages.includes(stageId) ||
        children.some((c) => filters.stages.includes(c))
      ) {
        open.add(stageId);
      }
    }
    return open;
  });

  const toggleExpand = (stageId: string) => {
    setExpandedStages((prev) => {
      const next = new Set(prev);
      if (next.has(stageId)) next.delete(stageId);
      else next.add(stageId);
      return next;
    });
  };

  // Fetch failures stay local to these two sections: the comboboxes show a
  // notice and the rest of the rail (and Discover) keeps working.
  const legislators = useLegislatorOptions();
  const allLegislators = legislators.data ?? [];
  const committees = useCommitteeOptions();

  return (
    <div className="space-y-4 md:space-y-3">
      {/* A dropdown, not a row of buttons: a year is added every session. */}
      <fieldset className="space-y-2">
        <legend className="text-sm font-bold">Session</legend>
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              aria-label={`Session: ${sessionText}`}
              className="h-10 w-full justify-between px-3 text-sm font-normal md:h-8"
            >
              <span className="truncate">{sessionText}</span>
              <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden="true" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-[--radix-popover-trigger-width] p-1.5">
            <div className="max-h-72 overflow-y-auto">
              {YEARS.map((year) => (
                <label key={year} className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-muted">
                  <Checkbox checked={filters.years.includes(year)} onCheckedChange={() => toggleYear(year)} />
                  {year}
                </label>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      </fieldset>
      <Segments
        legend="Chamber"
        name="chamber"
        multiple
        options={[
          { value: 'house', label: 'House' },
          { value: 'senate', label: 'Senate' },
        ]}
        selected={filters.chambers}
        onToggle={(chamber) => toggleChamber(chamber as Chamber)}
      />
      <Segments
        legend="Status"
        name="status"
        options={[
          { value: 'all', label: 'All' },
          { value: 'alive', label: 'Active' },
          { value: 'dead', label: 'Failed' },
        ]}
        selected={[filters.deadFilter]}
        onToggle={(value) => onChange({ ...filters, deadFilter: value as DeadFilter })}
      />
      {/* User-scoped, so a signed-out visitor, who tracks nothing, is not offered it. */}
      {loggedIn && (
        <Segments
          legend="Tracking"
          name="tracking"
          options={TRACKED_OPTIONS}
          selected={[filters.trackedFilter]}
          onToggle={(value) => onChange({ ...filters, trackedFilter: value as TrackedFilter })}
        />
      )}

      {/* Checking both narrows to bills that are both. */}
      <fieldset className="space-y-2">
        <legend className="text-sm font-bold">Bill type</legend>
        <BillTypeCheckbox
          id="type-companion"
          label="Has a companion"
          hint="Same proposal in the other chamber"
          checked={filters.companionOnly}
          onChange={(companionOnly) => onChange({ ...filters, companionOnly })}
        />
        <BillTypeCheckbox
          id="type-fiscal"
          label="Fiscal"
          hint="Goes to a money committee (FIN or WAM)"
          checked={filters.fiscalOnly}
          onChange={(fiscalOnly) => onChange({ ...filters, fiscalOnly })}
        />
      </fieldset>

      <fieldset className="space-y-2">
        <LegendWithReset
          label="Stage"
          showReset={filters.stages.length > 0}
          onReset={() => onChange({ ...filters, stages: [] })}
        />
        {/*
          A dropdown rather than an inline list. 13 stages inline made the rail
          taller than its pane, and a nested scroll region inside an already
          scrolling rail was confusing to operate. The popover keeps the rail
          short and puts the long list in a surface of its own.
        */}
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              className="h-10 w-full justify-between px-3 text-sm font-normal md:h-8"
            >
              <span className="truncate">
                {filters.stages.length === 0
                  ? 'Any stage'
                  : filters.stages.length === 1
                    ? stageLabel(filters.stages[0])
                    : `${filters.stages.length} stages`}
              </span>
              <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden="true" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-[17rem] p-1.5">
            <div className="max-h-72 space-y-0.5 overflow-y-auto">
              {SIMPLIFIED_COLUMNS.map((column) => (
                <StageRow
                  key={column.id}
                  stageId={column.id}
                  selectedStages={filters.stages}
                  expanded={expandedStages.has(column.id)}
                  onToggleStage={toggleStage}
                  onToggleExpand={toggleExpand}
                />
              ))}
            </div>
          </PopoverContent>
        </Popover>
      </fieldset>

      {/* min-w-0: a fieldset defaults to min-width: min-content, so a long
          picked name would widen it past the rail and clip the Reset link. */}
      <fieldset className="min-w-0 space-y-2">
        <LegendWithReset
          label="Introduced by"
          showReset={filters.introducerIds.length > 0}
          onReset={() => onChange({ ...filters, introducerIds: [] })}
        />
        <LegislatorCombobox
          label="Introduced by"
          options={allLegislators}
          value={filters.introducerIds}
          onChange={(introducerIds) => onChange({ ...filters, introducerIds })}
          emptyText="No legislator found."
          loading={legislators.isPending}
          error={legislators.isError}
        />
      </fieldset>

      {/* min-w-0: a fieldset defaults to min-width: min-content, so a long
          picked name would widen it past the rail and clip the Reset link. */}
      <fieldset className="min-w-0 space-y-2">
        <LegendWithReset
          label="Referred to committee"
          hint="Bills referred to any of these committees."
          showReset={filters.committees.length > 0}
          onReset={() => onChange({ ...filters, committees: [] })}
        />
        <CommitteeCombobox
          label="Referred to committee"
          options={committees.data ?? []}
          value={filters.committees}
          onChange={(codes) => onChange({ ...filters, committees: codes })}
          loading={committees.isPending}
          error={committees.isError}
        />
      </fieldset>

      {/* Last, so it never pushes the groups down as it appears. */}
      {activeFilterCount(filters) > 0 && (
        <Button variant="link" onClick={onClear} className="h-auto p-0">
          Clear filters
        </Button>
      )}
    </div>
  );
}

/** A yes/no "Bill type" filter with an info button saying what the term means. */
function BillTypeCheckbox({
  id,
  label,
  hint,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(value) => onChange(value === true)}
        aria-describedby={`${id}-hint`}
      />
      <Label htmlFor={id} className="cursor-pointer py-1.5 text-sm font-normal md:py-0">
        {label}
      </Label>
      <InfoHint label={label} hint={hint} hintId={`${id}-hint`} />
    </div>
  );
}

/** A fieldset's legend with a Reset link on the right, shown once the group
    has a selection. Shared by every multi-pick filter so they clear alike. */
function LegendWithReset({
  label,
  hint,
  showReset,
  onReset,
}: {
  label: string;
  /** Shown from an info button beside the label. */
  hint?: string;
  showReset: boolean;
  onReset: () => void;
}) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2">
        <legend className="text-sm font-bold">{label}</legend>
        {hint && <InfoHint label={label} hint={hint} />}
      </div>
      {showReset && (
        <button
          type="button"
          onClick={onReset}
          className="text-sm font-semibold text-ulu underline decoration-1 underline-offset-[3px] hover:decoration-2"
        >
          Reset
        </button>
      )}
    </div>
  );
}

/**
 * One row of the Stage filter: a simplified stage with a checkbox that filters
 * to the whole group, plus — when the stage has concrete children — a chevron
 * that reveals them. Checking the parent still means "any bill at this stage";
 * checking a child narrows to that exact status. Both flow through the same
 * `stages` filter, so a parent and a child can coexist (the DB query dedupes).
 */
function StageRow({
  stageId,
  selectedStages,
  expanded,
  onToggleStage,
  onToggleExpand,
}: {
  stageId: string;
  selectedStages: string[];
  expanded: boolean;
  onToggleStage: (id: string) => void;
  onToggleExpand: (id: string) => void;
}) {
  const expandable = hasDetailedChildren(stageId);
  const groups = DETAILED_STAGE_GROUPS[stageId] ?? [];

  return (
    <div>
      <div className="flex items-center gap-1 rounded-sm hover:bg-muted">
        <label
          htmlFor={`stage-${stageId}`}
          className="flex flex-1 cursor-pointer items-center gap-2 px-2 py-1.5"
        >
          <Checkbox
            id={`stage-${stageId}`}
            className="shrink-0"
            checked={selectedStages.includes(stageId)}
            onCheckedChange={() => onToggleStage(stageId)}
          />
          <span className="text-sm capitalize leading-tight">{stageLabel(stageId)}</span>
        </label>
        {expandable && (
          <button
            type="button"
            onClick={() => onToggleExpand(stageId)}
            aria-expanded={expanded}
            aria-label={expanded ? `Collapse ${stageLabel(stageId)}` : `Expand ${stageLabel(stageId)}`}
            className="mr-1 shrink-0 rounded-sm p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronRight
              className={cn('h-3.5 w-3.5 transition-transform', expanded && 'rotate-90')}
              aria-hidden="true"
            />
          </button>
        )}
      </div>

      {expandable && expanded && (
        <div className="ml-4 border-l pl-2">
          {groups.map((group) => (
            <div key={group.heading} className="py-0.5">
              {/* Heading disambiguates the repeated titles (a "Scheduled 1st"
                  exists both pre- and post-crossover). Only shown when a stage
                  has more than one phase group to separate. */}
              {groups.length > 1 && (
                <p className="px-2 pt-1 text-[13px] font-semibold text-muted-foreground">
                  {group.heading}
                </p>
              )}
              {group.children.map((child) => (
                <label
                  key={child.id}
                  htmlFor={`stage-${child.id}`}
                  className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 hover:bg-muted"
                >
                  <Checkbox
                    id={`stage-${child.id}`}
                    className="shrink-0"
                    checked={selectedStages.includes(child.id)}
                    onCheckedChange={() => onToggleStage(child.id)}
                  />
                  <span className="text-sm leading-tight">{child.label}</span>
                </label>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * One question, its few answers side by side in a single row. Real checkboxes
 * (pick any) or radios (pick one) underneath, so keyboards and screen readers
 * get what they expect.
 */
export function Segments({
  legend,
  name,
  options,
  selected,
  onToggle,
  multiple = false,
}: {
  legend: string;
  name: string;
  options: { value: string; label: string }[];
  selected: string[];
  onToggle: (value: string) => void;
  multiple?: boolean;
}) {
  // The phone sheet can be mounted beside the rail: radios must not share a name.
  const id = useId();
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-bold">{legend}</legend>
      <div className="flex rounded-md border border-rule-strong bg-paper-raised">
        {options.map(({ value, label }) => (
          <label
            key={value}
            className="flex h-10 flex-1 cursor-pointer items-center justify-center whitespace-nowrap border-l border-rule px-2 text-[13px] first:rounded-l-[3px] first:border-l-0 last:rounded-r-[3px] hover:bg-paper-sunk has-[:checked]:bg-ulu-100 has-[:checked]:font-bold has-[:checked]:text-ulu has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring md:h-8"
          >
            <input
              type={multiple ? 'checkbox' : 'radio'}
              name={`${id}-${name}`}
              checked={selected.includes(value)}
              onChange={() => onToggle(value)}
              className="sr-only"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
