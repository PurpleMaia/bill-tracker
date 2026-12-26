'use client';

import React, { useRef, useState } from 'react';
import { MoreHorizontal, Tags, UserPlus, X } from 'lucide-react';
import { AddTagButton } from '@/components/tags/card-tag-selector';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { Bill } from '@/types/legislation';
import { AssignBillDialog } from './assign-bill-dialog';
import { RemoveFromBoardDialog } from './remove-from-board-dialog';

type Tool = 'tags' | 'assign' | 'remove';

const ITEM = 'min-h-11 gap-3 px-3 text-[15px]';

/**
 * A card's tools on touch screens: one finger-sized button that opens a list
 * with names, instead of three small icons side by side where "Remove" is easy
 * to hit by mistake.
 */
export function CardMenu({
  bill,
  canTag,
  canAssign,
  canRemove,
  onUntrack,
  className,
}: {
  bill: Bill;
  canTag: boolean;
  canAssign: boolean;
  canRemove: boolean;
  /** Set when this person may only stop tracking the bill themselves. */
  onUntrack?: () => void;
  className?: string;
}) {
  const [tool, setTool] = useState<Tool | null>(null);
  // Opened once the menu has closed, so the two don't fight over focus.
  const next = useRef<Tool | null>(null);
  const bind = (name: Tool) => ({
    open: tool === name,
    onOpenChange: (open: boolean) => setTool(open ? name : null),
  });

  if (!canTag && !canAssign && !canRemove && !onUntrack) return null;

  const menu = (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-10 w-10 text-ink/75 hover:bg-paper-sunk hover:text-primary"
          aria-label={`More for ${bill.bill_number}`}
        >
          <MoreHorizontal className="!size-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="min-w-52"
        onCloseAutoFocus={(e) => {
          if (!next.current) return;
          e.preventDefault();
          setTool(next.current);
          next.current = null;
        }}
      >
        {canTag && (
          <DropdownMenuItem className={ITEM} onSelect={() => { next.current = 'tags'; }}>
            <Tags />
            {bill.tags?.length ? 'Edit tags' : 'Add tags'}
          </DropdownMenuItem>
        )}
        {canAssign && (
          <DropdownMenuItem className={ITEM} onSelect={() => { next.current = 'assign'; }}>
            <UserPlus />
            Assign to someone
          </DropdownMenuItem>
        )}
        {canRemove && (
          <DropdownMenuItem className={`${ITEM} text-destructive focus:text-destructive`} onSelect={() => { next.current = 'remove'; }}>
            <X />
            Remove from board
          </DropdownMenuItem>
        )}
        {onUntrack && (
          <DropdownMenuItem className={`${ITEM} text-destructive focus:text-destructive`} onSelect={onUntrack}>
            <X />
            Untrack bill
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    // Clicks in the menu and dialogs bubble here through React: keep them from opening the bill.
    <div className={className} onClick={(e) => e.stopPropagation()}>
      {canTag ? <AddTagButton billId={bill.id} billTags={bill.tags} anchor={menu} {...bind('tags')} /> : menu}
      {canAssign && <AssignBillDialog bill={bill} trigger={null} {...bind('assign')} />}
      {canRemove && <RemoveFromBoardDialog bill={bill} trigger={null} {...bind('remove')} />}
    </div>
  );
}
