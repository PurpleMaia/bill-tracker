'use client';

import React, { useEffect, useState } from 'react';
import { SheetHeading, SwipeSheet } from '@/components/ui/swipe-sheet';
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
      header={<SheetHeading>Tags</SheetHeading>}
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
