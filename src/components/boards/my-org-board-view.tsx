'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { MyOrgBoard } from '@/types/tenant';
import { data } from '@/lib/data-client';
import { useAuth } from '@/hooks/contexts/auth-context';
import { Button } from '@/components/ui/button';
import { OrganizationDialog, type OrganizationTab } from '@/components/admin/organization-dialog';
import { publicBoardUrl } from '@/lib/boards/board-routes';
import { BoardLoading } from './board-loading';
import { CopyLinkButton } from './copy-link-button';
import { OrgBoardHeader } from './org-identity';
import { BoardNote } from './public-board-view';
import { ReadOnlyOrgBoard } from './read-only-org-board';

/**
 * An org admin's view of their own board at /community/<slug>, the link they
 * share. It works while the board is private, so they can check it first.
 * OrgBoardRoute shows it to admins of that organization only.
 */
export function MyOrgBoardView() {
  const { activeTenant } = useAuth();
  const tenantId = activeTenant?.tenantId;
  const [board, setBoard] = useState<MyOrgBoard | null>(null);
  const [failed, setFailed] = useState(false);
  // Closing Organization Settings reloads, so a visibility change shows at once.
  const [orgTab, setOrgTab] = useState<OrganizationTab | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  useEffect(() => {
    if (!tenantId) return;
    let current = true;
    data.boards
      .getMyOrgBoard({ tenantId })
      .then((b) => {
        if (!current) return;
        setBoard(b);
        setFailed(false);
      })
      .catch(() => current && setFailed(true));
    return () => { current = false; };
  }, [tenantId, reloadKey]);

  if (failed) {
    return (
      <BoardNote title="We couldn’t load your board" actions={<Button onClick={() => { setFailed(false); setBoard(null); reload(); }}>Try again</Button>}>
        Check your connection, then try again.
      </BoardNote>
    );
  }
  if (!board) return <BoardLoading />;

  const { org, publicBoard } = board;
  return (
    <>
      <ReadOnlyOrgBoard
        board={board}
        trackable={false}
        banner={
          <OrgBoardHeader
            name={org.name}
            isPublic={publicBoard}
            note={publicBoard ? 'Anyone can see this board' : 'Only you can see this until you make your board public'}
          >
            {/* A private board has no link to share yet. */}
            {publicBoard && (
              <>
                <CopyLinkButton url={publicBoardUrl(org.slug)} label="Copy link to your board" text="Copy link" className="max-md:hidden" />
                <CopyLinkButton url={publicBoardUrl(org.slug)} label="Copy link to your board" className="h-11 w-11 md:hidden" />
              </>
            )}
            <Button size="sm" variant="outline" className="shrink-0 max-md:h-11" onClick={() => setOrgTab('settings')}>Settings</Button>
          </OrgBoardHeader>
        }
        whenEmpty={
          <BoardNote title="Nothing on your board yet" actions={<Button asChild><Link href="/find-bills">Find bills</Link></Button>}>
            Bills your team tracks show up here.
          </BoardNote>
        }
      />
      <OrganizationDialog
        tab={orgTab}
        onTabChange={(tab) => {
          setOrgTab(tab);
          if (tab === null) reload();
        }}
      />
    </>
  );
}
