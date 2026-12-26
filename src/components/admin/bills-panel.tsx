'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useBillDialogParam } from '@/hooks/use-bill-dialog-param';
import { useHeldLoading } from '@/hooks/use-held-loading';
import type { AdminData } from '@/hooks/use-query-admin';
import { searchBillsLocal } from '@/lib/bills/bill-search';
import { billStagePhrase, billTone, TONE_CLASS } from '@/lib/bills/bill-status-line';
import { plainNumber } from '@/lib/bills/companions';
import { cn, formatBillHeadline } from '@/lib/core/utils';
import { currentTrackers, needsSomeone, orderForAssigning } from '@/lib/tenants/org-people';
import type { BillWithInterns } from '@/types/admin';
import type { Bill } from '@/types/legislation';
import { EmptyNote, LIST, ListBones, LoadError, nameList, plural, TEXT_BUTTON } from './admin-parts';
import { BillPeopleDialog } from './bill-people-dialog';

/** The person filter's value for bills no one has. */
export const NO_ONE = 'no-one';
const EVERYONE = 'everyone';

/** Every bill on the board and who has it, starting with the ones no one has. */
export function BillsPanel({ admin, person, onPerson, onAssign }: {
  admin: AdminData;
  person: string | null;
  onPerson: (person: string | null) => void;
  /** Open the assign dialog with these bills ticked. */
  onAssign: (billIds: string[]) => void;
}) {
  const { bills, people } = admin;
  const { open: openBill } = useBillDialogParam();
  const showBones = useHeldLoading(bills.isPending);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<BillWithInterns | null>(null);

  const ordered = useMemo(() => orderForAssigning(bills.data ?? []), [bills.data]);
  const orphans = ordered.filter(needsSomeone);
  const shown = useMemo(() => {
    const found = query.trim()
      ? new Set(searchBillsLocal(ordered.map((b) => ({ ...b, id: b.bill_id, description: '' }) as unknown as Bill), query).map((b) => b.id))
      : null;
    return ordered.filter((bill) => {
      if (found && !found.has(bill.bill_id)) return false;
      if (person === null) return true;
      const on = currentTrackers(bill);
      return person === NO_ONE ? on.length === 0 : on.some((p) => p.id === person);
    });
  }, [ordered, query, person]);

  if (bills.isError) return <LoadError what="Your bills" onRetry={() => bills.refetch()} />;
  if (showBones || !bills.data) return <div aria-busy="true"><ListBones rows={8} /></div>;
  if (ordered.length === 0) return <EmptyNote title="No bills yet">Assign a bill to someone and it joins your board.</EmptyNote>;

  return (
    <>
      <div className="mb-3 flex flex-col gap-2 md:flex-row md:items-center md:gap-3">
        <div className="relative md:w-80">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Bill number, title or keyword" aria-label="Search bills" className="pl-9 max-md:h-11" />
        </div>
        <Select value={person ?? EVERYONE} onValueChange={(v) => onPerson(v === EVERYONE ? null : v)}>
          <SelectTrigger aria-label="Show bills of" className="border-rule-strong bg-paper-raised font-semibold max-md:h-11 md:w-52"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={EVERYONE}>Everyone’s bills</SelectItem>
            <SelectItem value={NO_ONE}>Bills no one has</SelectItem>
            {people.data?.map((p) => <SelectItem key={p.id} value={p.id}>{p.username}</SelectItem>)}
          </SelectContent>
        </Select>
        {(person !== null || query.trim()) && <p className="text-sm text-ink-muted" role="status">{plural(shown.length, 'bill')}</p>}
      </div>

      {orphans.length > 0 && person === null && !query.trim() && (
        <p className="mb-3 flex flex-wrap items-center gap-x-3 text-[15px] leading-[22px]">
          <span><strong>{plural(orphans.length, 'bill')}</strong> {orphans.length === 1 ? 'has' : 'have'} no one on {orphans.length === 1 ? 'it' : 'them'}.</span>
          <button type="button" className={TEXT_BUTTON} onClick={() => onAssign(orphans.map((b) => b.bill_id))}>
            Assign {orphans.length === 1 ? 'it' : orphans.length === 2 ? 'both' : `all ${orphans.length}`}
          </button>
        </p>
      )}

      {shown.length === 0 ? (
        <EmptyNote title={person === NO_ONE && !query.trim() ? 'Every bill has someone' : 'No bills match'}>
          <Button variant="outline" className="mt-3 text-ink" onClick={() => { setQuery(''); onPerson(null); }}>Show all bills</Button>
        </EmptyNote>
      ) : (
        <ul className={LIST}>
          {shown.map((bill) => (
            <BillRow key={bill.bill_id} bill={bill} onOpen={() => openBill(bill.bill_id)} onEdit={() => setEditing(bill)} />
          ))}
        </ul>
      )}
      <BillPeopleDialog admin={admin} bill={editing} onClose={() => setEditing(null)} />
    </>
  );
}

function BillRow({ bill, onOpen, onEdit }: { bill: BillWithInterns; onOpen: () => void; onEdit: () => void }) {
  const input = { bill_number: bill.bill_number ?? '', status: bill.current_status, dead: bill.dead, companion: null };
  const tone = TONE_CLASS[billTone(input)];
  const number = plainNumber(bill.bill_number ?? '');
  const on = currentTrackers(bill);
  const gone = bill.tracked_by.filter((p) => p.is_member === false);
  const stage = <span className={cn('inline-block max-w-full truncate rounded-full px-2.5 py-0.5 align-top font-sans text-[13px] font-semibold leading-[18px]', tone.bg, tone.text)}>{billStagePhrase(input, null)}</span>;
  return (
    <li className={cn('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 px-4 py-3 md:grid-cols-[minmax(0,1fr)_170px_190px_76px] md:gap-x-5 md:px-5', bill.dead && 'bg-lehua-50')}>
      <button
        type="button"
        onClick={onOpen}
        className="group min-w-0 rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:col-span-2 md:flex md:items-baseline md:gap-3"
      >
        <span className="flex shrink-0 items-center justify-between gap-3 max-md:mb-0.5 md:w-[4.75rem]">
          <span className="docket text-[15px] text-ulu">{number}</span>
          <span className="min-w-0 md:hidden">{stage}</span>
        </span>
        <span className={cn('line-clamp-2 font-display text-base font-bold leading-[21px] tracking-[-0.01em] group-hover:underline', bill.dead && 'text-ink-muted')}>
          {formatBillHeadline({ bill_title: bill.bill_title ?? '', nickname: bill.nickname })}
        </span>
      </button>
      <span className="hidden min-w-0 md:block">{stage}</span>
      <p className="min-w-0 text-sm leading-5">
        {on.length > 0
          ? <span className="line-clamp-2">{nameList(on.map((p) => p.username))}</span>
          : <><span className="font-bold">No one</span>{gone.length > 0 && <span className="text-ink-muted"> ({nameList(gone.map((p) => p.username))} left)</span>}</>}
      </p>
      <div className="text-right">
        {on.length > 0
          ? <button type="button" className={TEXT_BUTTON} onClick={onEdit} aria-label={`Change who has ${number}`}>Change</button>
          : <Button variant="outline" size="sm" className="max-md:h-10" onClick={onEdit} aria-label={`Assign ${number}`}>Assign</Button>}
      </div>
    </li>
  );
}
