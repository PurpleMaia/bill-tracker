'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { PublicBoard } from '@/types/tenant';
import { data } from '@/lib/data-client';
import { useAuth } from '@/hooks/contexts/auth-context';
import { Button } from '@/components/ui/button';
import { NoteCard } from '@/components/ui/note-card';
import { listBefore } from '@/hooks/use-list-place';
import { COMMUNITY_BROWSE, publicBoardPath, publicBoardUrl } from '@/lib/boards/board-routes';
import { APPEAR } from '@/lib/core/motion';
import { BoardLoading } from './board-loading';
import { CopyLinkButton } from './copy-link-button';
import { FollowButton } from './follow-button';
import { OrgBoardHeader } from './org-identity';
import { ReadOnlyOrgBoard } from './read-only-org-board';

/** A board page with no board to show: why, and the way on. */
export function BoardNote({ title, children, actions }: { title: string; children: React.ReactNode; actions: React.ReactNode }) {
  return (
    <div className="flex flex-1 items-center justify-center p-4 md:p-8">
      <NoteCard title={title} actions={actions} className={APPEAR}>{children}</NoteCard>
    </div>
  );
}

export function BrowseOrgsLink() {
  return (
    <Button asChild>
      <Link href={COMMUNITY_BROWSE}>Browse organizations</Link>
    </Button>
  );
}

/** Follow for a board page, which has to look up whether you already do. */
function BoardFollow({ org }: { org: PublicBoard['org'] }) {
  const { user } = useAuth();
  // Keyed on the id, not the object, so a session refresh doesn't refetch.
  const userId = user?.id;
  const [following, setFollowing] = useState<boolean | null>(null);
  useEffect(() => {
    if (!userId) return;
    let current = true;
    data.boards
      .listFollowed()
      .then((orgs) => current && setFollowing(orgs.some((o) => o.tenantId === org.tenantId)))
      // Following twice does nothing, so an unknown answer can still be pressed.
      .catch(() => current && setFollowing(false));
    return () => { current = false; };
  }, [userId, org.tenantId]);
  return <FollowButton org={org} following={following} onChange={setFollowing} />;
}

/** One organization's public board at /community/<slug>. Anyone can open it. */
export function PublicBoardView({ slug }: { slug: string }) {
  const { activeTenant } = useAuth();
  const [board, setBoard] = useState<PublicBoard | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'not-found' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setStatus('loading');
    data.boards
      .getPublicBoard({ slug })
      .then((b) => {
        if (!current) return;
        setBoard(b);
        setStatus(b ? 'ready' : 'not-found');
      })
      .catch(() => current && setStatus('error'));
    return () => { current = false; };
  }, [slug, attempt]);

  if (status === 'loading') return <BoardLoading />;

  if (status === 'error') {
    return (
      <BoardNote title="We couldn’t load this board" actions={<Button onClick={() => setAttempt((n) => n + 1)}>Try again</Button>}>
        Check your connection, then try again.
      </BoardNote>
    );
  }

  if (!board) {
    return (
      <BoardNote title="This board isn’t public" actions={<BrowseOrgsLink />}>
        The link may be wrong, or the organization has made its board private.
      </BoardNote>
    );
  }

  const { org } = board;
  // A member's own organization: its bills are on their board already.
  const own = org.tenantId === activeTenant?.tenantId;
  return (
    <ReadOnlyOrgBoard
      board={board}
      trackable={!own}
      banner={
        <OrgBoardHeader name={org.name} note={org.description} backTo={listBefore(publicBoardPath(org.slug))}>
          <CopyLinkButton url={publicBoardUrl(org.slug)} label="Copy link to this board" text="Copy link" className="max-md:hidden" />
          {!own && <BoardFollow org={org} />}
        </OrgBoardHeader>
      }
      whenEmpty={
        <BoardNote title="Nothing on this board yet" actions={<BrowseOrgsLink />}>
          Bills show up here once {org.name} tracks them.
        </BoardNote>
      }
    />
  );
}
