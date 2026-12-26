'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Bone, Bones } from '@/components/ui/bone';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ClipboardList, ListChecks, Search, type LucideIcon } from 'lucide-react';
import { bulkUpdateBillTagsAction, getTagsAction } from '@/app/actions/tags';
import { searchBillsLocal } from '@/lib/bills/bill-search';
import { matchBillNumberList } from '@/lib/bills/bill-number-list';
import { BULK_TAG_MAX_BILLS } from '@/lib/auth/validators';
import { plainNumber } from '@/lib/bills/companions';
import { cn, formatBillHeadline } from '@/lib/core/utils';
import { APPEAR } from '@/lib/core/motion';
import type { Tag } from '@/types/legislation';
import { toast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useHeldLoading } from '@/hooks/use-held-loading';
import { useBills } from '@/hooks/contexts/bills-context';
import { TagChip, TagToggle } from './tag-chip';

interface BulkTagPanelProps {
  /** Called after a successful apply (the Tags dialog closes itself). */
  onDone: () => void;
}

type Mode = 'add' | 'remove';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Two or more options side by side, one of them on. */
function Choice<T extends string>({ label, value, options, onChange, className }: {
  label: string;
  value: T;
  /** `danger` turns red when on: the choice takes something away. */
  options: { value: T; label: string; icon?: LucideIcon; danger?: boolean }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn('inline-flex overflow-hidden rounded-md border border-rule-strong', className)}>
      {options.map(({ value: option, label: text, icon: Icon, danger }) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => { if (value !== option) onChange(option); }}
          className={cn(
            'flex h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap border-l border-rule-strong px-3.5 text-sm first:border-l-0 md:h-9',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
            value !== option ? 'font-medium hover:bg-paper-sunk' : danger ? 'bg-lehua-100 font-bold text-lehua' : 'bg-ulu-100 font-bold text-ulu',
          )}
        >
          {Icon && <Icon className="h-4 w-4 shrink-0 max-[359px]:hidden" aria-hidden="true" />}
          {text}
        </button>
      ))}
    </div>
  );
}

/**
 * Org-admin panel for adding or removing tags on many bills at once. Bills
 * come from the current board, picked from a searchable checklist or by
 * pasting a list of bill numbers. The Tags dialog's "Tag many bills" tab; it mounts
 * fresh each time the tab opens, so a previous run's selection can't be
 * re-applied by accident.
 */
export function BulkTagPanel({ onDone }: BulkTagPanelProps) {
  const { activeTenant } = useAuth();
  const tenantId = activeTenant?.tenantId;
  const { bills, updateBill } = useBills();
  const [tags, setTags] = useState<Tag[]>([]);
  const [loadingTags, setLoadingTags] = useState(!!tenantId);
  const showBones = useHeldLoading(loadingTags);
  const [mode, setMode] = useState<Mode>('add');
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [selectedBillIds, setSelectedBillIds] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [pasted, setPasted] = useState('');
  const [pasteResult, setPasteResult] = useState<{ matched: number; unmatched: string[] } | null>(null);
  const [source, setSource] = useState<'board' | 'paste'>('board');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!tenantId) return;
    let cancelled = false;
    setLoadingTags(true);
    getTagsAction({ tenantId })
      .then((fetched) => { if (!cancelled) setTags(fetched); })
      .catch(() => toast({ title: 'Error', description: 'Failed to load tags', variant: 'destructive' }))
      .finally(() => { if (!cancelled) setLoadingTags(false); });
    return () => { cancelled = true; };
  }, [tenantId]);

  const sortedBills = useMemo(
    () => [...bills].sort((a, b) => a.bill_number.localeCompare(b.bill_number, undefined, { numeric: true })),
    [bills]
  );
  const shownBills = useMemo(
    () => (query.trim() ? searchBillsLocal(sortedBills, query) : sortedBills),
    [sortedBills, query]
  );
  const allShownSelected = shownBills.length > 0 && shownBills.every((b) => selectedBillIds.has(b.id));

  const toggleTag = (tagId: string) =>
    setSelectedTagIds((prev) => (prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]));

  const toggleBill = (billId: string) =>
    setSelectedBillIds((prev) => {
      const next = new Set(prev);
      if (next.has(billId)) next.delete(billId);
      else next.add(billId);
      return next;
    });

  const toggleAllShown = () =>
    setSelectedBillIds((prev) => {
      const next = new Set(prev);
      for (const bill of shownBills) {
        if (allShownSelected) next.delete(bill.id);
        else next.add(bill.id);
      }
      return next;
    });

  const selectPasted = () => {
    const { matchedIds, unmatched } = matchBillNumberList(pasted, bills);
    setSelectedBillIds((prev) => new Set([...prev, ...matchedIds]));
    setPasteResult({ matched: matchedIds.length, unmatched });
  };

  const handleApply = async () => {
    if (!tenantId) return;
    setSaving(true);
    try {
      const updated = await bulkUpdateBillTagsAction({
        billIds: Array.from(selectedBillIds),
        tagIds: selectedTagIds,
        mode,
        tenantId,
      });
      for (const [billId, billTags] of Object.entries(updated)) {
        updateBill(billId, { tags: billTags });
      }
      toast({
        title: 'Tags updated',
        description: `${mode === 'add' ? 'Added' : 'Removed'} ${plural(selectedTagIds.length, 'tag')} ${mode === 'add' ? 'to' : 'from'} ${plural(Object.keys(updated).length, 'bill')}.`,
      });
      onDone();
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to update tags',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  // Mirror the server's cap so an oversized selection is flagged here, not on Apply.
  const overLimit = selectedBillIds.size > BULK_TAG_MAX_BILLS;
  const canApply = selectedTagIds.length > 0 && selectedBillIds.size > 0 && !overLimit && !saving;

  const applyLabel = saving
    ? 'Saving…'
    : selectedTagIds.length === 0
      ? 'Choose a tag'
      : selectedBillIds.size === 0
        ? 'Choose bills'
        : `${mode === 'add' ? 'Add' : 'Remove'} ${plural(selectedTagIds.length, 'tag')} ${mode === 'add' ? 'to' : 'from'} ${plural(selectedBillIds.size, 'bill')}`;
  const textButton = 'text-sm font-semibold text-ulu underline decoration-1 underline-offset-[3px] hover:decoration-2 disabled:opacity-50 max-md:py-2';

  return (
    <>
      {/* One scroller for both steps; only the bill search stays put. */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 md:px-6">
        <section aria-busy={loadingTags} className="space-y-3 border-b border-rule py-4 md:py-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-bold">1. Choose tags</h3>
            <Choice
              label="Add or remove"
              value={mode}
              onChange={setMode}
              options={[{ value: 'add', label: 'Add' }, { value: 'remove', label: 'Remove', danger: true }]}
            />
          </div>
          {showBones ? (
            <Bones className="flex flex-wrap gap-1.5">
              {['w-32', 'w-24', 'w-28', 'w-20'].map((width) => <Bone key={width} className={cn('h-10 md:h-8', width)} />)}
            </Bones>
          ) : tags.length === 0 ? (
            <p className="text-sm text-muted-foreground">No tags yet. Add one under “Your tags” first.</p>
          ) : (
            <div className={cn('flex flex-wrap gap-1.5', APPEAR)}>
              {tags.map((tag) => (
                <TagToggle key={tag.id} tag={tag} selected={selectedTagIds.includes(tag.id)} onToggle={() => toggleTag(tag.id)} />
              ))}
            </div>
          )}
        </section>

        <section className="pt-4 md:pt-5">
          <h3 className="mb-2.5 text-sm font-bold">2. Choose bills</h3>
          <Choice
            label="How to choose bills"
            className="flex"
            value={source}
            onChange={setSource}
            options={[
              { value: 'board', label: 'Pick from the board', icon: ListChecks },
              { value: 'paste', label: 'Paste a list', icon: ClipboardList },
            ]}
          />

          {source === 'paste' ? (
            <div key="paste" className={cn('space-y-3 pb-6 pt-3', APPEAR)}>
              <Textarea
                value={pasted}
                onChange={(e) => { setPasted(e.target.value); setPasteResult(null); }}
                placeholder={'HB1334, SB45\nHB 12 HD1'}
                aria-label="Bill numbers"
                rows={6}
              />
              <div className="flex items-start justify-between gap-3">
                <p className="text-[13px] leading-[18px] text-muted-foreground">
                  Use commas, spaces or new lines. Only bills on this board can be tagged.
                </p>
                <Button variant="outline" size="sm" className="shrink-0 max-md:h-10" onClick={selectPasted} disabled={!pasted.trim()}>
                  Select bills
                </Button>
              </div>
              {pasteResult && (
                <div className="rounded-md bg-paper-sunk px-3 py-2 text-sm" role="status">
                  <p>Selected {plural(pasteResult.matched, 'bill')}.</p>
                  {pasteResult.unmatched.length > 0 && (
                    <p className="mt-0.5 text-destructive">Not on this board: {pasteResult.unmatched.join(', ')}</p>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div key="board" className={cn('pt-1', APPEAR)}>
              <div className="sticky top-0 z-[1] flex items-center gap-3 border-b border-rule bg-paper-raised py-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Bill number, title or keyword"
                    aria-label="Search bills"
                    className="pl-9 max-md:h-11"
                  />
                </div>
                <button type="button" className={cn(textButton, 'shrink-0')} onClick={toggleAllShown} disabled={shownBills.length === 0}>
                  {allShownSelected ? 'Clear all' : 'Select all'}
                </button>
              </div>
              {shownBills.length === 0 ? (
                <p className="py-6 text-sm text-muted-foreground">No bills match.</p>
              ) : (
                <ul className="divide-y divide-rule">
                  {shownBills.map((bill) => (
                    <li key={bill.id}>
                      <label className="-mx-2 flex cursor-pointer items-start gap-3 rounded-md px-2 py-2.5 hover:bg-paper-sunk">
                        <Checkbox checked={selectedBillIds.has(bill.id)} onCheckedChange={() => toggleBill(bill.id)} className="mt-0.5" />
                        <span className="min-w-0 flex-1">
                          <span className="flex min-w-0 gap-2.5 text-sm leading-5">
                            <span className="w-[4.5rem] shrink-0 font-mono font-bold text-ulu">{plainNumber(bill.bill_number)}</span>
                            <span className="truncate">{formatBillHeadline(bill) ?? bill.description}</span>
                          </span>
                          {!!bill.tags?.length && (
                            <span className="mt-1 flex flex-wrap gap-1 pl-[5.125rem]">
                              {bill.tags.map((tag) => <TagChip key={tag.id} tag={tag} />)}
                            </span>
                          )}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 md:justify-end md:px-6">
        {overLimit && (
          <p className="text-sm text-destructive" role="status">
            {BULK_TAG_MAX_BILLS.toLocaleString()} bills at most at a time.
          </p>
        )}
        {selectedBillIds.size > 0 && (
          <button type="button" className={cn(textButton, 'shrink-0')} onClick={() => setSelectedBillIds(new Set())}>
            Clear bills
          </button>
        )}
        <Button
          className="h-11 flex-1 md:h-10 md:flex-none"
          onClick={handleApply}
          disabled={!canApply}
          variant={mode === 'remove' ? 'destructive' : 'default'}
        >
          {applyLabel}
        </Button>
      </div>
    </>
  );
}
