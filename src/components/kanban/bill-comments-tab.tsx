'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, Lock, MessageSquare, Trash2, Users } from 'lucide-react';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useIsMobile } from '@/hooks/use-mobile';
import { toast } from '@/hooks/use-toast';
import type { BillCommentsState } from '@/hooks/use-bill-comments';
import { cn } from '@/lib/core/utils';
import { HAWAII_TIME_ZONE } from '@/lib/testimony/hearing-schedule';
import { MAX_COMMENT_LENGTH, canDeleteComment, commentRoleLabel } from '@/lib/comments/bill-comments';
import type { BillComment } from '@/types/comments';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { LoginLink } from '@/components/auth/login-link';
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

/** Show the character counter once a comment is this close to the limit. */
const COUNTER_THRESHOLD = MAX_COMMENT_LENGTH - 500;
/** Width of the Delete action a swipe reveals on mobile. */
const SWIPE_ACTION_WIDTH = 88;
/** A release past this much leftward drag snaps the row open. */
const SWIPE_OPEN_THRESHOLD = SWIPE_ACTION_WIDTH / 2;
/** Movement before a touch commits to horizontal (swipe) or vertical (scroll). */
const AXIS_LOCK_PX = 8;

function formatTimestamp(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: HAWAII_TIME_ZONE,
  });
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

/**
 * Mobile swipe-to-delete row: drag left to reveal a Delete button, tap it to
 * delete. The swipe plus tap is the confirmation, so no dialog follows. A
 * vertical drag is left to the scroller; only a clearly horizontal one swipes.
 */
function SwipeToDelete({
  open,
  onOpenChange,
  onDelete,
  deleting,
  label,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDelete: () => void;
  deleting: boolean;
  label: string;
  children: React.ReactNode;
}) {
  const start = useRef<{ x: number; y: number; base: number; axis: 'x' | 'y' | null } | null>(null);
  const [dragX, setDragX] = useState<number | null>(null);
  const offset = dragX ?? (open ? -SWIPE_ACTION_WIDTH : 0);

  return (
    <div className="relative overflow-hidden rounded-md">
      {/* The action sits behind the row and shows as the row slides left. It is
          only rendered while the row is moved: left in place at rest, its edge
          bleeds past the row's anti-aliased corners as a thin red line. */}
      {offset < 0 && (
      <div className="absolute inset-y-0 right-0 flex" style={{ width: SWIPE_ACTION_WIDTH }}>
        <button
          type="button"
          onClick={onDelete}
          disabled={deleting || !open}
          tabIndex={open ? 0 : -1}
          aria-hidden={!open}
          className="flex w-full flex-col items-center justify-center gap-1 bg-destructive text-xs font-medium text-destructive-foreground"
        >
          {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
          {label}
        </button>
      </div>
      )}
      <div
        className={cn('relative bg-background touch-pan-y', dragX === null && 'transition-transform duration-200')}
        style={{ transform: `translateX(${offset}px)` }}
        onTouchStart={(e) => {
          const t = e.touches[0];
          start.current = { x: t.clientX, y: t.clientY, base: open ? -SWIPE_ACTION_WIDTH : 0, axis: null };
        }}
        onTouchMove={(e) => {
          const s = start.current;
          if (!s) return;
          const t = e.touches[0];
          const dx = t.clientX - s.x;
          const dy = t.clientY - s.y;
          if (s.axis === null) {
            if (Math.abs(dx) < AXIS_LOCK_PX && Math.abs(dy) < AXIS_LOCK_PX) return;
            s.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
          }
          if (s.axis !== 'x') return;
          setDragX(Math.min(0, Math.max(-SWIPE_ACTION_WIDTH * 1.25, s.base + dx)));
        }}
        onTouchEnd={() => {
          const s = start.current;
          start.current = null;
          if (s?.axis === 'x' && dragX !== null) onOpenChange(dragX < -SWIPE_OPEN_THRESHOLD);
          // A tap on an open row closes it rather than doing nothing.
          else if (s?.axis === null && open) onOpenChange(false);
          setDragX(null);
        }}
        onTouchCancel={() => {
          start.current = null;
          setDragX(null);
        }}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * The bill dialog's Comments tab. In an org it is a shared thread: every member
 * sees every comment, each tagged with its author and their org role and
 * timestamped. Without an org it holds the user's own private notes. The
 * comments themselves are loaded by the dialog (`useBillComments`), which also
 * shows their count on the tab.
 */
export function BillCommentsTab({ state }: { state: BillCommentsState }) {
  const { user, activeTenant } = useAuth();
  const isMobile = useIsMobile();
  const inOrg = !!activeTenant?.tenantId;
  const { comments, canComment, loading, error: loadError, add, remove } = state;

  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<BillComment | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  // Mobile: the one row swiped open, if any.
  const [swipedId, setSwipedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Keep the newest comment in view after posting.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [comments.length]);

  if (!user) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
        <MessageSquare className="h-8 w-8 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">Sign in to keep notes on this bill.</p>
        <Button asChild variant="outline" size="sm">
          <LoginLink>Sign in</LoginLink>
        </Button>
      </div>
    );
  }

  const trimmedLength = draft.trim().length;
  const tooLong = draft.length > MAX_COMMENT_LENGTH;
  const canPost = trimmedLength > 0 && !tooLong && !posting;
  const noun = inOrg ? 'comment' : 'note';

  const post = async () => {
    if (!canPost) return;
    setPosting(true);
    try {
      await add(draft);
      setDraft('');
    } catch (e) {
      toast({ title: inOrg ? 'Could not post comment' : 'Could not save note', description: (e as Error).message, variant: 'destructive' });
    } finally {
      setPosting(false);
    }
  };

  const deleteComment = async (comment: BillComment) => {
    setDeletingId(comment.id);
    try {
      await remove(comment.id);
      setPendingDelete(null);
      setSwipedId(null);
    } catch (e) {
      toast({ title: 'Could not delete', description: (e as Error).message, variant: 'destructive' });
    } finally {
      setDeletingId(null);
    }
  };

  const renderComment = (c: BillComment, deletable: boolean) => (
    <article className="group flex gap-3 py-2">
      {inOrg && (
        <div
          aria-hidden
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground"
        >
          {initials(c.author)}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {inOrg && <span className="text-sm font-medium">{c.author}</span>}
          {inOrg && (
            <Badge variant={c.authorRole === 'admin' ? 'default' : 'secondary'} className="px-1.5 py-0 text-[11px] font-medium">
              {commentRoleLabel(c.authorRole)}
            </Badge>
          )}
          {inOrg && c.mine && <span className="text-xs text-muted-foreground">(you)</span>}
          <time dateTime={c.createdAt} className="text-xs text-muted-foreground tabular-nums">
            {formatTimestamp(c.createdAt)}
          </time>
          {/* Desktop only: on mobile, deleting is a swipe (see SwipeToDelete). */}
          {deletable && !isMobile && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="ml-auto h-7 w-7 text-muted-foreground opacity-0 hover:text-destructive group-hover:opacity-100 focus-visible:opacity-100"
              onClick={() => setPendingDelete(c)}
              aria-label={`Delete ${noun}`}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm">{c.body}</p>
      </div>
    </article>
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Who can see this — the one thing a writer needs to know before typing. */}
      <div className="flex shrink-0 items-center gap-2 border-b px-4 sm:px-6 py-3 text-sm text-muted-foreground">
        {inOrg ? (
          <>
            <Users className="h-4 w-4 shrink-0" />
            <span>Visible to everyone in <span className="font-medium text-foreground">{activeTenant!.name}</span></span>
          </>
        ) : (
          <>
            <Lock className="h-4 w-4 shrink-0" />
            <span>Private notes. Only you can see these.</span>
          </>
        )}
      </div>

      <ScrollArea className="flex-1 min-h-0">
        <div className="space-y-2 px-4 sm:px-6 py-3">
          {loading ? (
            <div className="flex items-center justify-center py-10 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : loadError ? (
            <p className="py-10 text-center text-sm text-destructive">{loadError}</p>
          ) : comments.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <MessageSquare className="h-8 w-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                {inOrg
                  ? 'No comments yet. Start the conversation with your team.'
                  : 'No notes yet. Jot down anything you want to remember about this bill.'}
              </p>
            </div>
          ) : (
            comments.map((c) => {
              const deletable = canDeleteComment({ mine: c.mine, inOrg, viewerRole: activeTenant?.orgRole });
              if (isMobile && deletable) {
                return (
                  <SwipeToDelete
                    key={c.id}
                    open={swipedId === c.id}
                    onOpenChange={(open) => setSwipedId(open ? c.id : null)}
                    onDelete={() => void deleteComment(c)}
                    deleting={deletingId === c.id}
                    label="Delete"
                  >
                    {renderComment(c, deletable)}
                  </SwipeToDelete>
                );
              }
              return <div key={c.id}>{renderComment(c, deletable)}</div>;
            })
          )}
          <div ref={bottomRef} />
        </div>
      </ScrollArea>

      {/* Composer, pinned below the thread. Only for users who track the bill;
          others can read the thread but are pointed at tracking instead. */}
      {!loading && !canComment ? (
        <div className="flex shrink-0 items-center gap-2 border-t bg-muted/30 px-4 sm:px-6 py-3 text-sm text-muted-foreground">
          <Lock className="h-4 w-4 shrink-0" />
          <span>
            {inOrg
              ? 'Track this bill to comment with your team.'
              : 'Track this bill to keep notes on it.'}
          </span>
        </div>
      ) : (
      <form
        className="shrink-0 border-t bg-background px-4 sm:px-6 py-3 space-y-2"
        onSubmit={(e) => { e.preventDefault(); post(); }}
      >
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // Enter sends; Shift+Enter inserts a newline. Skip while an IME is
            // composing (e.g. Japanese input), where Enter confirms the candidate.
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); post(); }
          }}
          placeholder={inOrg ? 'Add a comment for your team…' : 'Add a note…'}
          aria-label={inOrg ? 'New comment' : 'New note'}
          className="min-h-[72px] resize-none"
          disabled={posting}
        />
        <div className="flex items-center justify-between gap-2">
          <span className={cn('text-xs tabular-nums', tooLong ? 'text-destructive' : 'text-muted-foreground')}>
            {draft.length >= COUNTER_THRESHOLD && `${draft.length} / ${MAX_COMMENT_LENGTH}`}
          </span>
          <Button type="submit" size="sm" disabled={!canPost}>
            {posting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {inOrg ? 'Post comment' : 'Save note'}
          </Button>
        </div>
      </form>
      )}

      {/* Desktop delete confirmation (mobile confirms by swipe + tap). */}
      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => { if (!open && !deletingId) setPendingDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this {noun}?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete && !pendingDelete.mine
                ? `This removes ${pendingDelete.author}'s ${noun} for everyone in your org.`
                : inOrg
                  ? `This removes your ${noun} for everyone in your org.`
                  : 'This cannot be undone.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={!!deletingId}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); if (pendingDelete) void deleteComment(pendingDelete); }}
              disabled={!!deletingId}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deletingId && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
