'use client';

import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { assignMultipleBillsToUsers, getAssignableBills } from '@/app/actions/admin';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Choice } from '@/components/ui/choice';
import { Input } from '@/components/ui/input';
import { SheetHeading, SwipeSheet } from '@/components/ui/swipe-sheet';
import { useBills } from '@/hooks/contexts/bills-context';
import type { AdminData } from '@/hooks/use-query-admin';
import { toast } from '@/hooks/use-toast';
import { searchBillsLocal } from '@/lib/bills/bill-search';
import { plainNumber } from '@/lib/bills/companions';
import { APPEAR } from '@/lib/core/motion';
import { cn, formatBillHeadline } from '@/lib/core/utils';
import { currentTrackers, orderForAssigning } from '@/lib/tenants/org-people';
import type { AssignableBill } from '@/types/admin';
import type { Bill } from '@/types/legislation';
import { ListBones, LoadError, nameList, PersonCheck, plural, TEXT_BUTTON } from './admin-parts';

/** Rows drawn at once: past this, searching beats scrolling. */
const MAX_ROWS = 100;

type Row = AssignableBill & { who?: string };

/** Give several bills to several people. `selected` ticks bills to start with; null closes it. */
export function AssignBillsDialog({ admin, selected, onClose, onDone }: {
  admin: AdminData;
  selected: string[] | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [from, setFrom] = useState<string[]>([]);
  useEffect(() => { if (selected) setFrom(selected); }, [selected]);
  return (
    <SwipeSheet open={selected !== null} onClose={onClose} locked={saving} size="narrow" header={<SheetHeading>Assign bills</SheetHeading>}>
      <AssignForm admin={admin} start={selected ?? from} saving={saving} onSaving={setSaving} onDone={() => { onDone(); onClose(); }} />
    </SwipeSheet>
  );
}

/** Mounts fresh each time, so an earlier choice can't be sent by accident. */
function AssignForm({ admin, start, saving, onSaving, onDone }: {
  admin: AdminData;
  start: string[];
  saving: boolean;
  onSaving: (saving: boolean) => void;
  onDone: () => void;
}) {
  const { refreshBills } = useBills();
  const [people, setPeople] = useState<string[]>([]);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set(start));
  const [source, setSource] = useState<'board' | 'all'>(admin.bills.data?.length === 0 ? 'all' : 'board');
  const [query, setQuery] = useState('');
  const all = useQuery({
    queryKey: ['admin', 'assignable-bills', admin.tenantId],
    queryFn: async () => {
      const result = await getAssignableBills(admin.tenantId);
      if (!result.success) throw new Error(result.error);
      return result.data ?? [];
    },
    enabled: source === 'all',
    staleTime: 5 * 60_000,
  });

  const board = useMemo<Row[]>(
    () => orderForAssigning(admin.bills.data ?? []).filter((b) => !b.dead).map((b) => ({
      id: b.bill_id, bill_number: b.bill_number, bill_title: b.bill_title, nickname: b.nickname,
      who: nameList(currentTrackers(b).map((p) => p.username)) || 'No one',
    })),
    [admin.bills.data],
  );
  const rows = useMemo<Row[]>(() => {
    if (source === 'board') return board;
    const who = new Map(board.map((b) => [b.id, b.who]));
    return [...(all.data ?? [])]
      .sort((a, b) => (a.bill_number ?? '').localeCompare(b.bill_number ?? '', undefined, { numeric: true }))
      .map((b) => ({ ...b, who: who.get(b.id) }));
  }, [source, board, all.data]);
  const matches = useMemo(
    () => (query.trim() ? (searchBillsLocal(rows.map((r) => ({ ...r, description: '' }) as unknown as Bill), query) as unknown as Row[]) : rows),
    [rows, query],
  );

  const toggleBill = (id: string) =>
    setPicked((prev) => { const next = new Set(prev); if (!next.delete(id)) next.add(id); return next; });
  const names = (admin.people.data ?? []).filter((p) => people.includes(p.id)).map((p) => p.username);

  const assign = async () => {
    onSaving(true);
    const result = await assignMultipleBillsToUsers([...picked], people, admin.tenantId).catch(() => null);
    onSaving(false);
    if (!result?.success) {
      toast({ title: 'The bills weren’t assigned', description: result?.error ?? 'Please try again.', variant: 'destructive' });
      return;
    }
    toast(result.data?.assignmentsCreated
      ? { title: `${nameList(names)} ${names.length === 1 ? 'has' : 'have'} ${plural(picked.size, 'bill')} to follow` }
      : { title: 'Nothing changed', description: `${nameList(names)} already ${names.length === 1 ? 'has' : 'have'} ${picked.size === 1 ? 'this bill' : 'these bills'}.` });
    admin.refresh();
    refreshBills();
    onDone();
  };

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 md:px-6">
        <section className="border-b border-rule py-4">
          <h3 className="mb-1 text-sm font-bold">1. Choose people</h3>
          {admin.people.data?.map((person) => (
            <PersonCheck
              key={person.id}
              name={person.username}
              detail={person.role === 'admin' ? 'Admin' : 'Worker'}
              checked={people.includes(person.id)}
              onToggle={() => setPeople((prev) => (prev.includes(person.id) ? prev.filter((id) => id !== person.id) : [...prev, person.id]))}
            />
          ))}
        </section>

        <section className="pt-4">
          <h3 className="mb-2.5 text-sm font-bold">2. Choose bills</h3>
          <Choice
            label="Which bills to choose from"
            className="flex"
            value={source}
            onChange={setSource}
            options={[{ value: 'board', label: 'On your board' }, { value: 'all', label: 'All food bills' }]}
          />
          <div className="sticky top-0 z-[1] border-b border-rule bg-paper-raised py-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Bill number, title or keyword" aria-label="Search bills" className="pl-9 max-md:h-11" />
            </div>
          </div>
          {source === 'all' && all.isError ? (
            <LoadError what="The bills" onRetry={() => all.refetch()} />
          ) : source === 'all' && all.isPending ? (
            <div className="py-3" aria-busy="true"><ListBones /></div>
          ) : matches.length === 0 ? (
            <p className="py-6 text-sm text-ink-muted">No bills match.</p>
          ) : (
            <ul key={source} className={cn('divide-y divide-rule pb-4', APPEAR)}>
              {matches.slice(0, MAX_ROWS).map((bill) => (
                <li key={bill.id}>
                  <label className="-mx-2 flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 py-2.5 text-sm leading-5 hover:bg-paper-sunk">
                    <Checkbox checked={picked.has(bill.id)} onCheckedChange={() => toggleBill(bill.id)} />
                    <span className="w-[4.5rem] shrink-0 font-mono font-bold text-ulu">{plainNumber(bill.bill_number ?? '')}</span>
                    <span className="min-w-0 flex-1 truncate">{formatBillHeadline({ bill_title: bill.bill_title ?? '', nickname: bill.nickname })}</span>
                    {bill.who && <span className="max-w-[35%] shrink-0 truncate text-[13px] text-ink-muted">{bill.who}</span>}
                  </label>
                </li>
              ))}
              {matches.length > MAX_ROWS && (
                <li className="py-3 text-[13px] text-ink-muted">Showing {MAX_ROWS} of {matches.length.toLocaleString()}. Search to find the rest.</li>
              )}
            </ul>
          )}
        </section>
      </div>

      <div className="flex shrink-0 items-center gap-4 border-t border-rule px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 md:justify-end md:px-6">
        {picked.size > 0 && <button type="button" className={cn(TEXT_BUTTON, 'shrink-0')} disabled={saving} onClick={() => setPicked(new Set())}>Clear bills</button>}
        <Button className="h-11 min-w-0 flex-1 md:h-10 md:flex-none" onClick={assign} disabled={saving || people.length === 0 || picked.size === 0}>
          <span className="truncate">
            {saving ? 'Assigning…' : people.length === 0 ? 'Choose people' : picked.size === 0 ? 'Choose bills'
              : `Assign ${plural(picked.size, 'bill')} to ${names.length > 2 ? plural(names.length, 'person').replace('persons', 'people') : nameList(names)}`}
          </span>
        </Button>
      </div>
    </>
  );
}
