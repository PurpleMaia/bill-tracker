'use client';

import { SheetHeading, SwipeSheet } from '@/components/ui/swipe-sheet';
import { FADE_IN } from '@/lib/core/motion';
import { cn } from '@/lib/core/utils';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { InviteUserPanel } from '@/components/auth/invite-user-dialog';
import { useAuth } from '@/hooks/contexts/auth-context';
import { OrgSettingsPanel } from './org-settings-dialog';

export type OrganizationTab = 'settings' | 'invite';

/** Each tab scrolls on its own, so the tabs themselves stay in reach. */
const PANEL = cn('mt-0 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 data-[state=inactive]:hidden md:px-6', FADE_IN);

interface OrganizationDialogProps {
  /** The open tab, or null when the dialog is closed. */
  tab: OrganizationTab | null;
  onTabChange: (tab: OrganizationTab | null) => void;
}

/**
 * Org-admin tools, one tab per kind of setting. The avatar menu's
 * Organization items open it straight onto the matching tab.
 */
export function OrganizationDialog({ tab, onTabChange }: OrganizationDialogProps) {
  const { activeTenant } = useAuth();
  const close = () => onTabChange(null);

  return (
    <SwipeSheet open={tab !== null} onClose={close} size="narrow" header={<SheetHeading>{activeTenant?.name ?? 'Organization'}</SheetHeading>}>
      <Tabs value={tab ?? 'settings'} onValueChange={(v) => onTabChange(v as OrganizationTab)} className="flex min-h-0 flex-1 flex-col">
        <TabsList className="h-11 shrink-0 gap-5 px-4 md:px-6">
          <TabsTrigger value="settings" className="px-0">Settings</TabsTrigger>
          <TabsTrigger value="invite" className="px-0">Invite</TabsTrigger>
        </TabsList>
        {/* forceMount + hidden: switching tabs keeps a half-typed invite email. */}
        <TabsContent value="settings" forceMount className={PANEL}>
          <OrgSettingsPanel />
        </TabsContent>
        <TabsContent value="invite" forceMount className={PANEL}>
          <InviteUserPanel onInvited={close} />
        </TabsContent>
      </Tabs>
    </SwipeSheet>
  );
}
