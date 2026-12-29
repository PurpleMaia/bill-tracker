'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Plus } from 'lucide-react';
import { data } from '@/lib/data-client';
import { FROM_TESTIMONY } from '@/lib/take-action/routes';
import type { BillStatus } from '@/db/types';
import { useBills } from '@/hooks/contexts/bills-context';
import { useCommitteeNames } from '@/hooks/contexts/committee-names-context';
import { committeeName, currentChamber, spacedNumber } from '@/lib/bills/bill-status-line';
import { spellOutCountdown } from '@/lib/bills/card-facts';
import { formatNames } from '@/lib/bills/team-activity';
import { cn, formatBillHeadline } from '@/lib/core/utils';
import { HAWAII_TIME_ZONE, getTestimonyDeadline } from '@/lib/testimony/hearing-schedule';
import type { TestimonyBillOption } from '@/types/testimony';
import { Bone, Bones } from '@/components/ui/bone';
import { Button } from '@/components/ui/button';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';

/**
 * "Pick a bill" on Write testimony: any bill you track, the soonest hearing
 * first and bills closed to testimony last (still there to draft for), opening
 * the writer on that bill's current hearing round.
 * A bill whose current round you already wrote for opens that testimony.
 */
export function NewTestimonyButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<TestimonyBillOption[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  // Fetched on each open so a bill followed (or a hearing scheduled) since last time shows up.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setError(null);
    data.testimony
      .billOptions()
      .then((next) => {
        if (!cancelled) setOptions(next);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message ?? 'Failed to load your bills');
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const choose = (billId: string) => {
    setOpening(billId);
    router.push(`/bills/${billId}/testimony?from=${FROM_TESTIMONY}&round=current`);
  };

  const now = new Date();
  const hearingTime = (o: TestimonyBillOption) =>
    getTestimonyDeadline({ billStatus: o.billStatus as BillStatus, latestStatusText: o.latestStatusText, now }).hearingAt?.getTime() ?? Infinity;
  const scheduled = (options?.filter((o) => o.scheduled) ?? [])
    .map((o) => ({ o, at: hearingTime(o) }))
    .sort((a, b) => (a.at === b.at ? 0 : a.at < b.at ? -1 : 1))
    .map(({ o }) => o);
  const others = options?.filter((o) => !o.scheduled && o.closedReason === null) ?? [];
  const closed = options?.filter((o) => o.closedReason !== null) ?? [];

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Plus />
        Pick a bill
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput placeholder="Search bills you track" />
        <CommandList className="max-h-[60vh]">
          {options === null && !error ? (
            <Bones className="space-y-4 p-4">
              <Bone className="h-4 w-4/5" />
              <Bone className="h-4 w-3/5" />
              <Bone className="h-4 w-2/3" />
            </Bones>
          ) : error ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{error}</p>
          ) : (
            <>
              <CommandEmpty className="px-6 py-8 text-center text-sm text-muted-foreground">
                {options?.length === 0
                  ? 'You aren’t tracking any bills yet. Track one from Find Bills to write testimony for it.'
                  : 'No bills you track match your search.'}
              </CommandEmpty>
              {scheduled.length === 0 && (others.length > 0 || closed.length > 0) && (
                <p className="px-4 pb-1 pt-3 text-[13px] text-muted-foreground">
                  None of your bills have a hearing set. You can still start early.
                </p>
              )}
              {scheduled.length > 0 && (
                <CommandGroup heading="Hearing set">
                  {scheduled.map((option) => (
                    <BillOptionItem key={option.billId} option={option} opening={opening} onSelect={choose} />
                  ))}
                </CommandGroup>
              )}
              {others.length > 0 && (
                <CommandGroup heading="Waiting for a hearing">
                  {others.map((option) => (
                    <BillOptionItem key={option.billId} option={option} opening={opening} onSelect={choose} />
                  ))}
                </CommandGroup>
              )}
              {closed.length > 0 && (
                <CommandGroup heading="Testimony closed right now">
                  {closed.map((option) => (
                    <BillOptionItem key={option.billId} option={option} opening={opening} onSelect={choose} />
                  ))}
                </CommandGroup>
              )}
            </>
          )}
        </CommandList>
      </CommandDialog>
    </>
  );
}

function BillOptionItem({
  option,
  opening,
  onSelect,
}: {
  option: TestimonyBillOption;
  opening: string | null;
  onSelect: (billId: string) => void;
}) {
  const names = useCommitteeNames();
  const { teamTestimony, testimonyStatuses } = useBills();
  const now = new Date();
  const title = formatBillHeadline({ nickname: option.nickname, bill_title: option.billTitle }) ?? '';
  const committee = option.committee && committeeName(option.committee, names, currentChamber(option.billNumber, option.billStatus));
  const { hearingAt, countdown, urgent } = getTestimonyDeadline({
    billStatus: option.billStatus as BillStatus,
    latestStatusText: option.latestStatusText,
    now,
  });
  const where = option.closedReason
    ?? (option.scheduled
      ? `Hearing ${hearingAt ? HEARING_DAY.format(hearingAt) : 'set'}${committee ? ` with ${committee}` : ''}`
      : committee && `In ${committee}`);
  const testified = option.scheduled ? teamTestimony[option.billId]?.submittedBy ?? [] : [];
  const mine = !option.written ? null : testimonyStatuses[option.billId] === 'submitted' ? 'You sent yours' : 'Draft started';
  // Nothing is late once you or a teammate has sent one.
  const due = option.scheduled && countdown && testified.length === 0 && mine !== 'You sent yours' ? spellOutCountdown(countdown) : null;
  return (
    <CommandItem
      // cmdk filters on this value: the number either way it is typed, and every name shown.
      value={`${option.billNumber} ${spacedNumber(option.billNumber)} ${title} ${option.billTitle ?? ''} ${committee ?? ''}`}
      onSelect={() => onSelect(option.billId)}
      disabled={opening !== null}
      // Light teal-soft highlight instead of the shared deep-teal accent.
      className="flex items-start gap-3 data-[selected='true']:bg-secondary data-[selected=true]:text-secondary-foreground"
    >
      <span className="docket w-[72px] shrink-0 text-sm leading-5">{spacedNumber(option.billNumber)}</span>
      <span className="min-w-0 flex-1 text-sm">
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate font-bold">{title}</span>
          {due && (
            <span className={cn('shrink-0 text-[13px]', urgent ? 'font-bold text-alaea-800' : 'text-muted-foreground')}>
              {due.charAt(0).toUpperCase() + due.slice(1)}
            </span>
          )}
        </span>
        {where && <span className="block text-[13px] text-muted-foreground">{where}</span>}
        {(testified.length > 0 || mine) && (
          <span className="block text-[13px] font-bold text-kalo">
            {[mine, testified.length > 0 && `${formatNames(testified, 2)} testified for your team`].filter(Boolean).join('. ')}
          </span>
        )}
      </span>
      {opening === option.billId && <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-muted-foreground" />}
    </CommandItem>
  );
}

const HEARING_DAY = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: HAWAII_TIME_ZONE });
