'use client';

import { useEffect, useRef, useState } from 'react';
import { Send, Trash2 } from 'lucide-react';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useHeldLoading } from '@/hooks/use-held-loading';
import { useIsMobile } from '@/hooks/use-mobile';
import { toast } from '@/hooks/use-toast';
import type { BillCommentsState } from '@/hooks/use-bill-comments';
import { APPEAR } from '@/lib/core/motion';
import { cn } from '@/lib/core/utils';
import { HAWAII_TIME_ZONE } from '@/lib/testimony/hearing-schedule';
import { MAX_COMMENT_LENGTH, canDeleteComment, commentRoleLabel } from '@/lib/comments/bill-comments';
import type { BillComment } from '@/types/comments';
import { Bone, Bones } from '@/components/ui/bone';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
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
import { LINK, PANEL, SectionTitle, Timeline, TimelineItem } from './parts';

/** Show the character counter once a comment is this close to the limit. */
const COUNTER_THRESHOLD = MAX_COMMENT_LENGTH - 500;
/** Width of the Delete action a swipe reveals on mobile. */
const SWIPE_ACTION_WIDTH = 88;
/** A release past this much leftward drag snaps the row open. */
const SWIPE_OPEN_THRESHOLD = SWIPE_ACTION_WIDTH / 2;
/** Movement before a touch commits to horizontal (swipe) or vertical (scroll). */
const AXIS_LOCK_PX = 8;

/**
 * Comments typed but not posted, kept while the page is open so closing the
 * dialog or changing tabs never loses them. Keyed by user, org and bill.
 */
const unposted = new Map<string, string>();

/** "Feb 8 at 2:00 PM", with the year once it is not this one. */
function formatTimestamp(iso: string): string {
  const at = new Date(iso);
  const year = (d: Date) => d.toLocaleDateString('en-US', { year: 'numeric', timeZone: HAWAII_TIME_ZONE });
  const day = at.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: year(at) === year(new Date()) ? undefined : 'numeric',
    timeZone: HAWAII_TIME_ZONE,
  });
  return `${day} at ${at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: HAWAII_TIME_ZONE })}`;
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
          className="flex w-full flex-col items-center justify-center gap-1 bg-destructive text-[13px] font-semibold text-destructive-foreground"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          {label}
        </button>
      </div>
      )}
      <div
        className={cn('relative touch-pan-y bg-paper-raised', dragX === null && 'transition-transform duration-200')}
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

/** PLACEHOLDER: sample entries until the team's actions are recorded. */
const SAMPLE_ACTIONS = [
  { what: 'Contacted the House Education chair', who: 'Noe Sample, by email', at: 'Feb 9 at 3:20 PM' },
  { what: 'Testimony submitted, in support', who: 'Kai Sample', at: 'Feb 9 at 11:45 AM' },
  { what: 'Testimony draft started', who: 'Kai Sample', at: 'Feb 8 at 2:10 PM' },
  { what: 'Status changed to Hearing scheduled', who: 'Kai Sample', at: 'Feb 8 at 1:55 PM' },
  { what: 'Started tracking', who: 'Noe Sample', at: 'Jan 22 at 10:05 AM' },
];

function ActionsTaken() {
  return (
    <section className={cn(PANEL, 'bg-paper-sunk max-md:order-last md:overflow-y-auto')}>
      <SectionTitle className="mb-1">Actions taken</SectionTitle>
      {/* Goes with SAMPLE_ACTIONS: nobody should take these for their team's work. */}
      <p className="mb-3 text-[13px] leading-[18px] text-ink-muted">Sample entries. Your team&apos;s own will show here later.</p>
      <Timeline>
        {SAMPLE_ACTIONS.map((action) => (
          <TimelineItem key={action.what} className="text-sm">
            <h4 className="font-bold">{action.what}</h4>
            <p className="text-ink-muted">{action.who}</p>
            <p className="text-ink-muted">{action.at}</p>
          </TimelineItem>
        ))}
      </Timeline>
    </section>
  );
}

/**
 * The bill dialog's Comments tab. In an org it is a shared thread: every member
 * sees every comment with its author and their role. Without an org it holds the
 * user's own private notes. The comments are loaded by the dialog
 * (`useBillComments`), which also shows their count on the tab.
 */
export function CommentsTab({
  billId,
  state,
  trackButton,
}: {
  billId: string;
  state: BillCommentsState;
  /** Offered in place of the box to someone who does not track the bill. */
  trackButton: React.ReactNode;
}) {
  const { user, activeTenant } = useAuth();
  const isMobile = useIsMobile();
  const inOrg = !!activeTenant?.tenantId;
  const { comments, canComment, error: loadError, add, remove } = state;
  const loading = useHeldLoading(!!user && state.loading);
  const noun = inOrg ? 'comment' : 'note';

  const draftKey = `${user?.id}:${activeTenant?.tenantId ?? ''}:${billId}`;
  const [draft, setDraftState] = useState(() => unposted.get(draftKey) ?? '');
  const setDraft = (text: string) => {
    setDraftState(text);
    if (text) unposted.set(draftKey, text);
    else unposted.delete(draftKey);
  };
  const [posting, setPosting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<BillComment | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  // Mobile: the one row swiped open, if any.
  const [swipedId, setSwipedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Keep the newest comment in view, on opening and after posting.
  useEffect(() => {
    if (!loading) bottomRef.current?.scrollIntoView({ block: 'nearest' });
  }, [comments.length, loading]);

  if (!user) {
    return (
      <div className={PANEL}>
        <SectionTitle>Your notes</SectionTitle>
        <p className="mb-3 text-[15px] leading-[23px]">Log in to keep notes on this bill.</p>
        <Button asChild variant="outline">
          <LoginLink>Log in</LoginLink>
        </Button>
      </div>
    );
  }

  const trimmedLength = draft.trim().length;
  const tooLong = draft.length > MAX_COMMENT_LENGTH;
  const canPost = trimmedLength > 0 && !tooLong && !posting;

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
    <article className="py-4">
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-ink-muted">
        {inOrg && (
          <>
            <b className="text-[15px] font-bold leading-5 text-ink">{c.author}</b>
            <span>{commentRoleLabel(c.authorRole)}</span>
          </>
        )}
        <time dateTime={c.createdAt}>{formatTimestamp(c.createdAt)}</time>
        {deletable && (
          <button type="button" className={cn(LINK, 'ml-auto')} onClick={() => setPendingDelete(c)}>
            Delete<span className="sr-only"> this {noun}</span>
          </button>
        )}
      </p>
      <p className="mt-1 max-w-[62ch] whitespace-pre-wrap break-words text-base leading-[25px]">{c.body}</p>
    </article>
  );

  return (
    <div className="flex min-h-full flex-col md:grid md:h-full md:grid-cols-[344px_minmax(0,1fr)]">
      <ActionsTaken />

      <section className={cn(PANEL, 'md:overflow-y-auto')} aria-busy={loading || undefined}>
        <SectionTitle className="mb-0">{inOrg ? 'Team comments' : 'Your notes'}</SectionTitle>
        {loading ? (
          <Bones>
            {[0, 1].map((i) => (
              <div key={i} className={cn('py-4', i > 0 && 'border-t border-rule')}>
                <Bone className="my-1 h-3 w-56" />
                <Bone className="mt-3 h-3 w-80 max-w-full" />
              </div>
            ))}
          </Bones>
        ) : (
          <div className={APPEAR}>
            {loadError ? (
              <p role="alert" className="mt-3 text-[15px] leading-[23px]">{loadError}</p>
            ) : comments.length === 0 ? (
              <p className="mt-3 text-[15px] leading-[23px]">
                {inOrg ? 'No one has commented yet.' : 'You have no notes on this bill yet.'}
              </p>
            ) : (
              <ol className="divide-y divide-rule">
                {comments.map((c) => {
                  const deletable = canDeleteComment({ mine: c.mine, inOrg, viewerRole: activeTenant?.orgRole });
                  return (
                    <li key={c.id}>
                      {isMobile && deletable ? (
                        <SwipeToDelete
                          open={swipedId === c.id}
                          onOpenChange={(open) => setSwipedId(open ? c.id : null)}
                          onDelete={() => void deleteComment(c)}
                          deleting={deletingId === c.id}
                          label="Delete"
                        >
                          {renderComment(c, deletable)}
                        </SwipeToDelete>
                      ) : (
                        renderComment(c, deletable)
                      )}
                    </li>
                  );
                })}
              </ol>
            )}

            {/* Only people who track the bill can write; others read the thread. */}
            {canComment ? (
              <form
                className="mt-6"
                onSubmit={(e) => { e.preventDefault(); void post(); }}
              >
                <label htmlFor="new-comment" className="font-display text-[17px] font-bold leading-[22px]">
                  Add a {noun}
                </label>
                <Textarea
                  id="new-comment"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    // Enter sends; Shift+Enter inserts a newline. Skip while an IME is
                    // composing (e.g. Japanese input), where Enter confirms the candidate.
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void post(); }
                  }}
                  className="mt-2 min-h-[88px] resize-none border-rule-strong bg-paper-raised text-base leading-[25px] md:text-base"
                  disabled={posting}
                />
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[13px] leading-[18px] text-ink-muted">
                    {inOrg ? `Everyone in ${activeTenant!.name} can see this` : 'Only you can see this'}
                    {draft.length >= COUNTER_THRESHOLD && (
                      <span className={cn('ml-2 tabular-nums', tooLong && 'font-semibold text-lehua')}>
                        {draft.length} of {MAX_COMMENT_LENGTH} characters
                      </span>
                    )}
                  </p>
                  <Button type="submit" variant="outline" disabled={!canPost}>
                    <Send aria-hidden="true" />
                    {inOrg ? 'Post comment' : 'Save note'}
                  </Button>
                </div>
              </form>
            ) : (
              !loadError && (
                <div className="mt-6">
                  <p className="mb-3 text-[15px] leading-[23px]">
                    {inOrg ? 'Track this bill to comment with your team.' : 'Track this bill to keep notes on it.'}
                  </p>
                  {trackButton}
                </div>
              )
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </section>

      {/* Asked before Delete; a swipe confirms by its second tap. */}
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
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
