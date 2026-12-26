'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { getTagsAction, createTagAction, updateTagAction, deleteTagAction } from '@/app/actions/tags';
import { DEFAULT_TAG_COLOR, nextTagColor } from '@/lib/tags/tag-colors';
import type { Tag } from '@/types/legislation';
import { toast } from '@/hooks/use-toast';
import { useBills } from '@/hooks/contexts/bills-context';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useHeldLoading } from '@/hooks/use-held-loading';
import { Bone, Bones } from '@/components/ui/bone';
import { APPEAR } from '@/lib/core/motion';
import { cn } from '@/lib/core/utils';
import { TagChip } from './tag-chip';
import { TagColorPicker } from './tag-color-picker';

/** Create, rename, recolor and delete the org's tags. The Tags dialog's Manage tab. */
export function TagManagementPanel() {
  const [tags, setTags] = useState<Tag[]>([]);
  // True from the first frame, so "No tags yet" never flashes by.
  const [loading, setLoading] = useState(true);
  const showBones = useHeldLoading(loading);
  const [editingTag, setEditingTag] = useState<Tag | null>(null);
  const [newTagName, setNewTagName] = useState('');
  /** Null until one is picked: a colour no other tag has is suggested. */
  const [newTagColor, setNewTagColor] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Tag | null>(null);
  const [saving, setSaving] = useState(false);
  const { refreshBills } = useBills();
  const { activeTenant } = useAuth();

  useEffect(() => {
    loadTags();
  }, []);

  const loadTags = async () => {
    try {
      if (!activeTenant) return;
      const fetchedTags = await getTagsAction({ tenantId: activeTenant.tenantId });
      setTags(fetchedTags);
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to load tags',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  // The list shows what changed, so only failures need a message.
  const save = async (work: () => Promise<void>, failed: string) => {
    if (saving) return;
    setSaving(true);
    try {
      await work();
    } catch (error) {
      toast({ title: 'Error', description: error instanceof Error ? error.message : failed, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateTag = () => {
    const name = newTagName.trim();
    if (!name || loading) return;
    return save(async () => {
      const color = newTagColor ?? nextTagColor(tags.map((t) => t.color));
      const newTag = await createTagAction({ name, color, tenantId: activeTenant!.tenantId });
      // First, where it is seen without scrolling.
      setTags((prev) => [newTag, ...prev]);
      setNewTagName('');
      setNewTagColor(null);
    }, 'Failed to create tag');
  };

  const handleUpdateTag = (tag: Tag) => {
    const name = tag.name.trim();
    if (!name) return;
    return save(async () => {
      const updated = await updateTagAction({ id: tag.id, name, color: tag.color || undefined, tenantId: activeTenant!.tenantId });
      setTags((prev) => prev.map((t) => (t.id === tag.id ? updated : t)));
      setEditingTag(null);
      await refreshBills(); // the tag as it shows on bills
    }, 'Failed to update tag');
  };

  const handleDeleteTag = (tagId: string) =>
    save(async () => {
      await deleteTagAction({ id: tagId, tenantId: activeTenant!.tenantId });
      setTags((prev) => prev.filter((t) => t.id !== tagId));
      setPendingDelete(null);
      await refreshBills();
    }, 'Failed to delete tag');

  return (
    <div className="px-4 pb-6 md:px-6" aria-busy={loading}>
      <form
        className="space-y-3 border-b border-rule py-4 md:py-5"
        onSubmit={(e) => { e.preventDefault(); void handleCreateTag(); }}
      >
        <label htmlFor="new-tag-name" className="block text-sm font-bold">New tag</label>
        <div className="flex gap-2">
          <Input
            id="new-tag-name"
            placeholder="Tag name"
            maxLength={50}
            className="max-md:h-11"
            value={newTagName}
            onChange={(e) => setNewTagName(e.target.value)}
          />
          <Button type="submit" className="shrink-0 max-md:h-11" disabled={!newTagName.trim() || saving || loading}>
            <Plus aria-hidden="true" />
            Add tag
          </Button>
        </div>
        <TagColorPicker value={newTagColor ?? (showBones ? null : nextTagColor(tags.map((t) => t.color)))} onChange={setNewTagColor} />
      </form>

      {showBones ? (
        <Bones className="divide-y divide-rule">
          {['w-28', 'w-16', 'w-24', 'w-20'].map((width) => (
            <div key={width} className="flex h-14 items-center justify-between md:h-12">
              <Bone className={cn('h-6', width)} />
              <span className="flex gap-6">
                <Bone className="h-4 w-4" />
                <Bone className="h-4 w-4" />
              </span>
            </div>
          ))}
        </Bones>
      ) : tags.length === 0 ? (
        <p className="py-6 text-sm leading-relaxed text-muted-foreground">
          No tags yet. Use them to group bills by topic, priority or who is following them.
        </p>
      ) : (
        <ul className={cn('divide-y divide-rule', APPEAR)}>
          {tags.map((tag) =>
            editingTag?.id === tag.id ? (
              <li key={tag.id}>
                <form
                  className="space-y-3 py-4"
                  onSubmit={(e) => { e.preventDefault(); void handleUpdateTag(editingTag); }}
                >
                  <Input
                    autoFocus
                    aria-label="Tag name"
                    maxLength={50}
                    className="max-md:h-11"
                    value={editingTag.name}
                    onChange={(e) => setEditingTag({ ...editingTag, name: e.target.value })}
                  />
                  <TagColorPicker value={editingTag.color || DEFAULT_TAG_COLOR} onChange={(color) => setEditingTag({ ...editingTag, color })} />
                  <div className="flex gap-2">
                    <Button type="submit" className="max-md:h-11" disabled={!editingTag.name.trim() || saving}>Save</Button>
                    <Button type="button" variant="outline" className="max-md:h-11" onClick={() => setEditingTag(null)}>Cancel</Button>
                  </div>
                </form>
              </li>
            ) : (
              <li key={tag.id} className="flex min-h-14 items-center justify-between gap-3 md:min-h-12">
                <TagChip tag={tag} className="text-sm leading-5" />
                <span className="-mr-2.5 flex shrink-0">
                  <Button variant="ghost" size="icon" aria-label={`Edit ${tag.name}`} title="Edit" onClick={() => setEditingTag({ ...tag })}>
                    <Pencil aria-hidden="true" />
                  </Button>
                  <Button variant="ghost" size="icon" aria-label={`Delete ${tag.name}`} title="Delete" className="hover:text-lehua" onClick={() => setPendingDelete(tag)}>
                    <Trash2 aria-hidden="true" />
                  </Button>
                </span>
              </li>
            ),
          )}
        </ul>
      )}

      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => { if (!open && !saving) setPendingDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{pendingDelete?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              This takes the tag off every bill for everyone in your organization. The bills stay.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); if (pendingDelete) void handleDeleteTag(pendingDelete.id); }}
              disabled={saving}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete tag
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
