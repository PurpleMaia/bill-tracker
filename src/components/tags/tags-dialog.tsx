'use client';

import React, { useEffect, useState } from 'react';
import { Close, Title } from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { SwipeSheet } from '@/components/ui/swipe-sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/core/utils';
import { FADE_IN } from '@/lib/core/motion';
import { TagManagementPanel } from './tag-management-panel';
import { BulkTagPanel } from './bulk-tag-panel';

export type TagsDialogTab = 'manage' | 'bulk';

interface TagsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTab?: TagsDialogTab;
}

/**
 * The org admin's one place for tags: create/edit them, and add or remove them
 * on many bills at once. The same sheet as bill details on phones.
 */
export function TagsDialog({ isOpen, onClose, defaultTab = 'manage' }: TagsDialogProps) {
  const [tab, setTab] = useState<TagsDialogTab>(defaultTab);

  useEffect(() => {
    if (isOpen) setTab(defaultTab);
  }, [isOpen, defaultTab]);

  return (
    <SwipeSheet
      open={isOpen}
      onClose={onClose}
      size="narrow"
      header={
        <div className="flex items-center justify-between px-4 pb-1 pt-7 md:px-6 md:pt-4">
          <Title className="font-display text-xl font-extrabold leading-[26px] tracking-[-0.01em]">Tags</Title>
          <Close
            aria-label="Close"
            className="-mr-2.5 hidden h-10 w-10 items-center justify-center rounded-md hover:bg-ink/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:flex"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </Close>
        </div>
      }
    >
      <Tabs value={tab} onValueChange={(v) => setTab(v as TagsDialogTab)} className="flex min-h-0 flex-1 flex-col">
        <TabsList className="h-11 shrink-0 gap-5 px-4 md:px-6">
          <TabsTrigger value="manage" className="px-0">Your tags</TabsTrigger>
          <TabsTrigger value="bulk" className="px-0">Tag many bills</TabsTrigger>
        </TabsList>
        <TabsContent value="manage" className={cn('mt-0 min-h-0 flex-1 overflow-y-auto overscroll-contain', FADE_IN)}>
          <TagManagementPanel />
        </TabsContent>
        <TabsContent value="bulk" className={cn('mt-0 flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden', FADE_IN)}>
          <BulkTagPanel onDone={onClose} />
        </TabsContent>
      </Tabs>
    </SwipeSheet>
  );
}
