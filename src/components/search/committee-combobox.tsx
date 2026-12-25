'use client';

import { useState } from 'react';
import { ChevronsUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/core/utils';
import type { CommitteeOption } from '@/db/queries/committees';

interface CommitteeComboboxProps {
  /** Accessible name of the trigger. */
  label: string;
  /** Already ordered by chamber then name by the query. */
  options: CommitteeOption[];
  /** Selected committee codes; a bill matches ANY of them. */
  value: string[];
  onChange: (codes: string[]) => void;
  loading?: boolean;
  error?: boolean;
}

/** Match plain substrings of the code + name keywords (see LegislatorCombobox). */
function filterByKeywords(_value: string, search: string, keywords?: string[]): number {
  const needle = search.trim().toLowerCase();
  if (!needle) return 1;
  return (keywords ?? []).join(' ').toLowerCase().includes(needle) ? 1 : 0;
}

/** House, Senate, then anything else (joint/unknown), keeping the query's order within each. */
function groupByChamber(options: CommitteeOption[]): { heading: string; items: CommitteeOption[] }[] {
  const order = ['House', 'Senate'];
  const groups = new Map<string, CommitteeOption[]>();
  for (const o of options) {
    const key = o.chamber && order.includes(o.chamber) ? o.chamber : 'Other';
    groups.set(key, [...(groups.get(key) ?? []), o]);
  }
  return [...order, 'Other']
    .filter((k) => groups.has(k))
    .map((k) => ({ heading: k, items: groups.get(k)! }));
}

/**
 * Searchable multi-select committee picker, the committee twin of
 * LegislatorCombobox: a checkbox list grouped by chamber that stays open while
 * you tick several.
 */
export function CommitteeCombobox({
  label,
  options,
  value,
  onChange,
  loading = false,
  error = false,
}: CommitteeComboboxProps) {
  const [open, setOpen] = useState(false);
  const selectedSet = new Set(value);
  const single = value.length === 1 ? options.find((o) => o.code === value[0]) : undefined;

  const toggle = (code: string) =>
    onChange(selectedSet.has(code) ? value.filter((v) => v !== code) : [...value, code]);

  const triggerText = loading
    ? 'Loading committees…'
    : error
      ? "Couldn't load committees"
      : value.length === 0
        ? 'Any committee'
        : value.length === 1
          ? single
            ? `${single.name} (${single.code})`
            : value[0]
          : `${value.length} committees`;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label={label}
          disabled={loading || error}
          className="group h-10 w-full justify-between px-3 text-sm font-normal md:h-8"
        >
          <span
            className={cn(
              'truncate',
              value.length === 0 && 'text-muted-foreground group-hover:text-accent-foreground',
            )}
          >
            {triggerText}
          </span>
          <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[19rem] p-0">
        <Command filter={filterByKeywords}>
          <CommandInput placeholder="Search by name or code…" className="h-9 text-xs" />
          <CommandList className="max-h-72">
            <CommandEmpty className="py-4 text-center text-xs text-muted-foreground">
              No committee found.
            </CommandEmpty>
            {groupByChamber(options).map((group) => (
              <CommandGroup key={group.heading} heading={group.heading}>
                {group.items.map((o) => {
                  const checked = selectedSet.has(o.code);
                  return (
                    <CommandItem
                      key={o.code}
                      value={o.code}
                      keywords={[o.code, o.name]}
                      onSelect={() => toggle(o.code)}
                      className="cursor-pointer items-start gap-2 text-xs data-[selected=true]:bg-muted data-[selected=true]:text-foreground"
                    >
                      <Checkbox
                        checked={checked}
                        tabIndex={-1}
                        aria-hidden="true"
                        className="pointer-events-none mt-0.5 shrink-0"
                      />
                      <span className="min-w-0">
                        <span className="block leading-tight">
                          {o.name}
                          {checked && <span className="sr-only"> (selected)</span>}
                        </span>
                        <span className="block text-xs leading-tight text-muted-foreground">
                          {o.code}
                        </span>
                      </span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
