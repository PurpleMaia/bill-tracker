'use client';

import React, { useState, useEffect } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Plus } from 'lucide-react';
import { cn } from '@/lib/core/utils';
import { getTagsAction, getBillTagsAction, updateBillTagsAction } from '@/app/actions/tags';
import type { Tag } from '@/types/legislation';
import { canApplyTags } from '@/lib/auth/permissions';
import { toast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useBills } from '@/hooks/contexts/bills-context';

/** A bill's tags on its card. Renders nothing without any. */
export function CardTags({ tags, className }: { tags?: Tag[]; className?: string }) {
  if (!tags?.length) return null;
  return (
    <div className={cn('flex flex-wrap gap-1', className)}>
      {tags.map((tag) => (
        <span
          key={tag.id}
          className="rounded-sm px-1.5 py-0.5 text-[13px] font-semibold leading-[18px] text-white"
          style={{ backgroundColor: tag.color || '#3b82f6' }}
        >
          {tag.name}
        </span>
      ))}
    </div>
  );
}

interface AddTagButtonProps {
  billId: string;
  billTags?: Tag[];
  onTagsChange?: (tags: Tag[]) => void;
  /**
   * Display only. Set on another org's board (public, Following, embed):
   * `billTags` there are the viewed org's tags, and the viewer's own org has
   * no say over them.
   */
  readOnly?: boolean;
}

/** Opens the list of the org's tags to put on, or take off, a bill. */
export function AddTagButton({ billId, billTags = [], onTagsChange, readOnly = false }: AddTagButtonProps) {
  const [allTags, setAllTags] = useState<Tag[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const { activeTenant } = useAuth();
  const { updateBill } = useBills();

  // Org members may apply their org's tags on their own org's boards (rule in
  // canApplyTags); creating/renaming tags stays admin-only (tags dialog).
  const canManageTags = !readOnly && canApplyTags(activeTenant?.orgRole);

  // Use billTags prop directly for display - no local state sync needed
  const displayTags = billTags || [];

  useEffect(() => {
    // Guard inside the effect (not with an early return above) so the hook is
    // always called — an early `return null` before this useEffect changes the
    // hook count when activeTenant toggles, violating the Rules of Hooks.
    if (open && canManageTags && activeTenant) {
      const loadData = async () => {
        setLoading(true);
        try {
          const tags = await getTagsAction({ tenantId: activeTenant.tenantId });
          setAllTags(tags);
        } catch (error) {
          console.error('Failed to load tags:', error);
        } finally {
          setLoading(false);
        }
      };
      loadData();
    }
  }, [open, canManageTags, activeTenant]);

  const handleToggleTag = async (tag: Tag) => {
    if (!canManageTags || !activeTenant) return;

    const isSelected = displayTags.some(t => t.id === tag.id);
    let newSelectedTags: Tag[];

    if (isSelected) {
      newSelectedTags = displayTags.filter(t => t.id !== tag.id);
    } else {
      newSelectedTags = [...displayTags, tag];
    }

    setSaving(true);

    try {
      const updatedTags = await updateBillTagsAction({
        billId,
        tagIds: newSelectedTags.map(t => t.id),
        tenantId: activeTenant.tenantId,
      });
      toast({
        title: 'Success',
        description: 'Tags updated successfully',
      });
      // Update the bill's tags in the context without refreshing everything
      updateBill(billId, { tags: updatedTags });
      // Call onTagsChange callback if provided (for optimistic updates)
      if (onTagsChange) {
        onTagsChange(updatedTags);
      }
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

  if (!canManageTags) return null;

  return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            className="h-7 gap-1 rounded-sm px-1.5 text-[13px] font-semibold text-ink/75 hover:bg-paper-sunk hover:text-primary [&_svg]:size-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            <Plus />
            {displayTags.length === 0 ? 'Add tag' : 'Edit tags'}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-64 p-3" onClick={(e) => e.stopPropagation()}>
          <div className="space-y-2">
            <p className="mb-2 text-sm font-semibold">Tags</p>
            {loading ? (
              <p className="text-xs text-muted-foreground">Loading...</p>
            ) : allTags.length === 0 ? (
              <p className="text-xs text-muted-foreground">No tags yet</p>
            ) : (
              <div className="flex flex-wrap gap-1">
                {allTags.map((tag) => {
                  const isSelected = displayTags.some(t => t.id === tag.id);
                  return (
                    <Badge
                      key={tag.id}
                      variant={isSelected ? 'default' : 'outline'}
                      style={{
                        backgroundColor: isSelected ? (tag.color || '#3b82f6') : undefined,
                        color: isSelected ? 'white' : undefined,
                        cursor: saving ? 'not-allowed' : 'pointer',
                        opacity: saving ? 0.6 : 1,
                        padding: '2px 6px',
                      }}
                      onClick={() => !saving && handleToggleTag(tag)}
                      className="cursor-pointer text-xs"
                    >
                      {tag.name}
                    </Badge>
                  );
                })}
              </div>
            )}
          </div>
        </PopoverContent>
      </Popover>
  );
}

