'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, Lock, MessageSquare, Trash2, Users } from 'lucide-react';
import { useAuth } from '@/hooks/contexts/auth-context';
import { data } from '@/lib/data-client';
import { toast } from '@/hooks/use-toast';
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
 * The bill dialog's Comments tab. In an org it is a shared thread: every member
 * sees every comment, each tagged with its author and their org role and
 * timestamped. Without an org it holds the user's own private notes.
 */
export function BillCommentsTab({ billId }: { billId: string }) {
  const { user, activeTenant } = useAuth();
  const tenantId = activeTenant?.tenantId;
  const inOrg = !!tenantId;

  const [comments, setComments] = useState<BillComment[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<BillComment | null>(null);
  const [deleting, setDeleting] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user || !billId) return;
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setComments([]);
    data.comments
      .list({ billId, tenantId })
      .then((rows) => { if (!cancelled) setComments(rows); })
      .catch((e: Error) => { if (!cancelled) setLoadError(e.message || 'Failed to load comments'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [user, billId, tenantId]);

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

  const post = async () => {
    if (!canPost) return;
    setPosting(true);
    try {
      const comment = await data.comments.add({ billId, body: draft, tenantId });
      setComments((prev) => [...prev, comment]);
      setDraft('');
    } catch (e) {
      toast({ title: inOrg ? 'Could not post comment' : 'Could not save note', description: (e as Error).message, variant: 'destructive' });
    } finally {
      setPosting(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await data.comments.remove({ commentId: pendingDelete.id, tenantId });
      setComments((prev) => prev.filter((c) => c.id !== pendingDelete.id));
      setPendingDelete(null);
    } catch (e) {
      toast({ title: 'Could not delete', description: (e as Error).message, variant: 'destructive' });
    } finally {
      setDeleting(false);
    }
  };

  const noun = inOrg ? 'comment' : 'note';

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
        <div className="space-y-4 px-4 sm:px-6 py-4">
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
              return (
                <article key={c.id} className="group flex gap-3">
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
                      {deletable && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="ml-auto h-7 w-7 text-muted-foreground hover:text-destructive sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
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
            })
          )}
          <div ref={bottomRef} />
        </div>
      </ScrollArea>

      {/* Composer, pinned below the thread. */}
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
            {draft.length >= COUNTER_THRESHOLD ? `${draft.length} / ${MAX_COMMENT_LENGTH}` : <span className="hidden sm:inline">Enter to send · Shift + Enter for a new line</span>}
          </span>
          <Button type="submit" size="sm" disabled={!canPost}>
            {posting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {inOrg ? 'Post comment' : 'Save note'}
          </Button>
        </div>
      </form>

      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => { if (!open && !deleting) setPendingDelete(null); }}>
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
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); confirmDelete(); }}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
