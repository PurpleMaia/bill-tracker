'use client';

import { useState } from 'react';
import { Copy, ExternalLink, MoreVertical, Trash2 } from 'lucide-react';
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
import { Button, buttonVariants } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { NewTabHint } from '@/components/ui/new-tab-hint';
import { toast } from '@/hooks/use-toast';
import { toPublicCapitolUrl } from '@/lib/core/capitol-url';
import { data } from '@/lib/data-client';
import { tiptapPlainText } from '@/lib/testimony/tiptap-text';
import type { TestimonyListItem } from '@/types/testimony';

/** Copy, open the bill, or delete: a testimony row's ⋮ menu. */
export function TestimonyRowMenu({
  item,
  showRound,
  onDeleted,
  tenantId,
}: {
  item: TestimonyListItem;
  /** The bill has several testimonies — name the round in messages. */
  showRound: boolean;
  onDeleted: (testimonyId: string) => void;
  /** Active org, for reading a teammate's testimony. */
  tenantId: string | null;
}) {
  const isDraft = item.submittedAt === null;
  const [confirmOpen, setConfirmOpen] = useState(false);
  const which = showRound ? `${item.billNumber} (${item.label})` : item.billNumber;
  const [deleting, setDeleting] = useState(false);

  const handleCopy = async () => {
    try {
      const draft = await data.testimony.getById(item.id, item.mine ? null : tenantId);
      const text = tiptapPlainText(draft?.contentJson);
      if (!text) {
        toast({ title: 'Nothing to copy', description: 'This testimony has no text yet.' });
        return;
      }
      await navigator.clipboard.writeText(text);
      toast({ title: 'Copied', description: `Testimony for ${which} copied to clipboard.` });
    } catch {
      toast({ title: 'Copy failed', description: 'Could not copy the testimony text.', variant: 'destructive' });
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await data.testimony.removeById(item.id);
      onDeleted(item.id);
      toast({
        title: isDraft ? 'Draft deleted' : 'Testimony removed',
        description: isDraft
          ? `Your ${which} testimony draft was deleted.`
          : `Your ${which} testimony was removed.`,
      });
      setConfirmOpen(false);
    } catch {
      toast({ title: 'Delete failed', description: 'Could not delete the testimony. Please try again.', variant: 'destructive' });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="md:h-9 md:w-9"
            aria-label={`More actions for ${item.billNumber}`}
          >
            <MoreVertical />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem asChild>
            <a href={toPublicCapitolUrl(item.billUrl)} target="_blank" rel="noopener noreferrer">
              <ExternalLink />
              See the bill on the Capitol site
              <NewTabHint />
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={handleCopy}>
            <Copy />
            Copy testimony text
          </DropdownMenuItem>
          {/* Only the author can delete — teammates (admins included) can't. */}
          {item.mine && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-lehua focus:text-lehua"
                onClick={() => setConfirmOpen(true)}
              >
                <Trash2 />
                {isDraft ? 'Delete draft' : 'Remove from this list'}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {isDraft ? 'Delete this draft?' : 'Remove this testimony?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {isDraft
                ? `Your draft for ${which} will be deleted for good. You can’t undo this.`
                : `Your copy of the ${which} testimony will be deleted here. What you sent to the Capitol stays sent. You can’t undo this.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDelete();
              }}
              className={buttonVariants({ variant: 'destructive' })}
              disabled={deleting}
            >
              {deleting ? 'Deleting…' : isDraft ? 'Delete draft' : 'Remove'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
