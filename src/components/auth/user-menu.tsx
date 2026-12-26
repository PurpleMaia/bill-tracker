'use client';

import { useAuth } from '@/hooks/contexts/auth-context';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, Bell, Building2, CircleHelp, FileSpreadsheet, Heart, Loader2, LogOut, MailPlus, MessageSquare, MessageSquareText, Settings, Shield, ToggleRight, UserPen, UserPlus, X } from 'lucide-react';
import { FEEDBACK_FORM_URL } from '@/lib/core/feedback';
import { useKanbanBoard } from '@/hooks/contexts/kanban-board-context';
import { useState, useCallback } from 'react';
import { CreateOrgDialog } from './create-org-dialog';
import { ExportCsvDialog } from '@/components/kanban/export-csv-dialog';
import { SettingsDialog, type SettingsTab } from '@/components/settings/settings-dialog';
import { OrganizationDialog, type OrganizationTab } from '@/components/admin/organization-dialog';
import { isProfileIncomplete } from '@/lib/auth/profile';
import { isSysadmin } from '@/lib/auth/permissions';
import type { User } from '@/types/user';
import { NewTabHint } from '@/components/ui/new-tab-hint';
import { usePendingInvites } from '@/hooks/use-pending-invites';
import { useNotifications } from '@/hooks/use-notifications';
import { commentNotificationTitle, timeAgo } from '@/lib/notifications/notification-text';

/** Unread notifications listed in the menu; the rest are covered by Mark all read. */
const MENU_NOTIFICATION_LIMIT = 5;

export function UserMenu() {
  //gets user info and logout function from context
  const { user, logout, activeTenant, memberships, setActiveTenant, isPublicUser } = useAuth();
  const { setView } = useKanbanBoard();
  const pathname = usePathname();
  const [createOrgOpen, setCreateOrgOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  // Each tabbed dialog is open on a tab, or closed (null).
  const [settingsTab, setSettingsTab] = useState<SettingsTab | null>(null);
  const [orgTab, setOrgTab] = useState<OrganizationTab | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  // Org invites waiting for this account (from the email link, or not).
  const { invites, busyToken, join, decline } = usePendingInvites();
  const hasInvites = invites.length > 0;
  // Teammates' comments on bills this user tracks.
  const { items: notifications, unreadCount, markAllRead, openNotification } = useNotifications();
  const unreadNotifications = notifications.filter((n) => !n.read).slice(0, MENU_NOTIFICATION_LIMIT);
  const hasUnread = unreadCount > 0;
  const unreadLabel = `${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}`;

  // Defer dialog opens so the dropdown fully closes first
  const openSettings = useCallback((tab: SettingsTab) => {
    setDropdownOpen(false);
    setTimeout(() => setSettingsTab(tab), 0);
  }, []);

  const openOrganization = useCallback((tab: OrganizationTab) => {
    setDropdownOpen(false);
    setTimeout(() => setOrgTab(tab), 0);
  }, []);

  const openExportDialog = useCallback(() => {
    setDropdownOpen(false);
    setTimeout(() => setExportOpen(true), 0);
  }, []);

  const openCreateOrgDialog = useCallback(() => {
    setDropdownOpen(false);
    setTimeout(() => setCreateOrgOpen(true), 0);
  }, []);

  const profileIncomplete = isProfileIncomplete(user);

  //creates avatar with users first initial
  const handleLogout = async () => {
    setView('kanban'); // Reset view to 'kanban' on logout
    await logout();
  };

  const getInitials = (u: User) => {
    if (u.firstName && u.lastName) {
      return `${u.firstName.charAt(0)}${u.lastName.charAt(0)}`.toUpperCase();
    }
    return u.username.charAt(0).toUpperCase();
  };

  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ');

  return (
    <>
      <DropdownMenu open={dropdownOpen} onOpenChange={setDropdownOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label={
              hasInvites
                ? `Account menu — ${invites.length} organization invite${invites.length === 1 ? '' : 's'}`
                : hasUnread
                  ? `Account menu — ${unreadLabel}`
                  : profileIncomplete
                  ? 'Account menu — profile incomplete'
                  : 'Account menu'
            }
            className="relative h-8 w-8 rounded-full bg-secondary text-primary transition-shadow hover:bg-secondary hover:ring-2 hover:ring-primary/30 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Avatar className="h-8 w-8 border border-slate-300">
              <AvatarFallback>{user ? getInitials(user) : ''}</AvatarFallback>
            </Avatar>
            {/* Accounts created before names were collected: nudge them to
                fill in their profile via Edit Profile. */}
            {/* An org invite or unread notification outranks the profile nudge. */}
            {hasInvites || hasUnread ? (
              <span
                aria-hidden
                className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-white"
              />
            ) : profileIncomplete && (
              <span
                aria-hidden
                className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-yellow-400 ring-2 ring-white"
              />
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className={hasUnread ? 'w-72' : 'w-56'} align="end" forceMount>
          <DropdownMenuLabel className="font-normal">
            <div className="flex flex-col space-y-2">
              <p className="text-sm font-bold leading-none">{fullName || user?.username || ''}</p>
              {fullName && (
                <p className="text-xs leading-none text-muted-foreground">@{user?.username}</p>
              )}
              <p className="text-sm font-medium leading-none">{user ? user.email : ''}</p>
              <p className="text-xs leading-none text-muted-foreground">
                {activeTenant
                  && `${activeTenant.name} · ${activeTenant.orgRole === 'admin' ? 'Admin' : 'Member'}`
                }
              </p>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />

          {/* Org invites waiting for an answer — Join reloads into that org's board. */}
          {hasInvites && (
            <>
              <DropdownMenuLabel className="text-xs text-muted-foreground">
                Invitations
              </DropdownMenuLabel>
              {invites.map((invite) => {
                const busy = busyToken === invite.token;
                return (
                  <div key={invite.token}>
                    <DropdownMenuItem
                      disabled={busyToken !== null}
                      onSelect={(e) => {
                        e.preventDefault();
                        void join(invite);
                      }}
                      className="cursor-pointer items-start"
                    >
                      {busy ? (
                        <Loader2 className="mr-2 mt-0.5 h-4 w-4 animate-spin" />
                      ) : (
                        <MailPlus className="mr-2 mt-0.5 h-4 w-4 text-primary" />
                      )}
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate font-medium">Join {invite.orgName}</span>
                        <span className="truncate text-xs text-muted-foreground">Invited by {invite.invitedBy}</span>
                      </span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={busyToken !== null}
                      onSelect={(e) => {
                        e.preventDefault();
                        void decline(invite);
                      }}
                      className="cursor-pointer pl-8 text-xs text-muted-foreground"
                    >
                      <X className="mr-1.5 h-3 w-3" />
                      Decline
                    </DropdownMenuItem>
                  </div>
                );
              })}
              <DropdownMenuSeparator />
            </>
          )}

          {/* Unread notifications — clicking one opens the bill's Comments tab. */}
          {hasUnread && (
            <>
              <div className="flex items-center justify-between px-2 py-1.5">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <Bell className="h-3.5 w-3.5" />
                  Notifications
                  <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold leading-4 text-primary-foreground tabular-nums">
                    {unreadCount}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={markAllRead}
                  className="text-xs text-primary hover:underline focus-visible:outline-none focus-visible:underline"
                >
                  Mark all read
                </button>
              </div>
              {unreadNotifications.map((n) => (
                <DropdownMenuItem
                  key={n.id}
                  onSelect={() => openNotification(n)}
                  className="cursor-pointer items-start"
                >
                  <MessageSquare className="mr-2 mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex items-baseline gap-2">
                      <span className="truncate font-medium">{commentNotificationTitle(n.actorName, n.billNumber)}</span>
                      <span className="ml-auto shrink-0 text-[11px] text-muted-foreground tabular-nums">{timeAgo(n.createdAt)}</span>
                    </span>
                    {n.excerpt && (
                      <span className="line-clamp-2 text-xs text-muted-foreground">{n.excerpt}</span>
                    )}
                    {memberships.length > 1 && n.orgName && (
                      <span className="truncate text-[11px] text-muted-foreground">{n.orgName}</span>
                    )}
                  </span>
                </DropdownMenuItem>
              ))}
              {unreadCount > unreadNotifications.length && (
                <p className="px-2 pb-1.5 text-xs text-muted-foreground">
                  +{unreadCount - unreadNotifications.length} more
                </p>
              )}
              <DropdownMenuSeparator />
            </>
          )}

          {/* Org switcher — only when there is something to switch between */}
          {memberships.length > 1 && (
            <>
              <DropdownMenuLabel className="text-xs text-muted-foreground">
                Organization
              </DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={activeTenant?.tenantId ?? ''}
                onValueChange={setActiveTenant}
              >
                {memberships.map((m) => (
                  <DropdownMenuRadioItem key={m.tenantId} value={m.tenantId} className="cursor-pointer">
                    {m.name}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator />
            </>
          )}

          {isPublicUser && (
            <DropdownMenuItem onSelect={openCreateOrgDialog} className='cursor-pointer'>
              <Building2 className="mr-2 h-4 w-4" />
              <span>Create Organization</span>
            </DropdownMenuItem>
          )}

          {/* Settings are grouped by what they act on — you, or your org — in
              hover submenus, so the top level stays short. */}
          <DropdownMenuSub>
            {/* Hover reveals the submenu; a click opens the dialog on its first
                tab. preventDefault stops Radix opening the submenu as well. */}
            <DropdownMenuSubTrigger
              className="cursor-pointer"
              onClick={(e) => {
                e.preventDefault();
                openSettings('preferences');
              }}
            >
              <Settings />
              <span>Settings</span>
              {/* Carry the incomplete-profile nudge up to the collapsed group. */}
              {profileIncomplete && (
                <span className="ml-auto flex items-center">
                  <span aria-hidden className="h-2 w-2 rounded-full bg-yellow-400" />
                  <span className="sr-only">Profile incomplete</span>
                </span>
              )}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-48">
              <DropdownMenuItem onSelect={() => openSettings('preferences')} className='cursor-pointer'>
                <ToggleRight className="mr-2 h-4 w-4" />
                <span>Preferences</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openSettings('interests')} className='cursor-pointer'>
                <Heart className="mr-2 h-4 w-4" />
                <span>Interests</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openSettings('profile')} className='cursor-pointer'>
                <UserPen className="mr-2 h-4 w-4" />
                <span>Edit Profile</span>
                {profileIncomplete && (
                  <span className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span aria-hidden className="h-2 w-2 rounded-full bg-yellow-400" />
                    Incomplete
                  </span>
                )}
              </DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>

          {activeTenant?.orgRole === 'admin' && (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger
                className="cursor-pointer"
                onClick={(e) => {
                  e.preventDefault();
                  openOrganization('settings');
                }}
              >
                <Building2 />
                <span>Organization</span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-48">
                <DropdownMenuItem onSelect={() => openOrganization('settings')} className='cursor-pointer'>
                  <Shield className="mr-2 h-4 w-4" />
                  {/* Sits under the Organization submenu, so the parent supplies the noun. */}
                  <span>Settings</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => openOrganization('invite')} className='cursor-pointer'>
                  <UserPlus className="mr-2 h-4 w-4" />
                  <span>Invite User</span>
                </DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          )}

          <DropdownMenuSeparator />
          {/* Board-level action, like Trello's board menu: on phones it's the
              only home for export (the board toolbar keeps just Filters). */}
          <DropdownMenuItem onSelect={openExportDialog} className='cursor-pointer'>
            <FileSpreadsheet className="mr-2 h-4 w-4" />
            <span>Export bills</span>
          </DropdownMenuItem>
          {isSysadmin(user) && (
            <DropdownMenuItem asChild className='cursor-pointer'>
              <Link href="/analytics">
                <BarChart3 className="mr-2 h-4 w-4" />
                <span>Analytics</span>
              </Link>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem asChild className='cursor-pointer'>
            <Link href="/guide">
              <CircleHelp className="mr-2 h-4 w-4" />
              <span>Guide</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className='cursor-pointer'>
            <a href={FEEDBACK_FORM_URL} target="_blank" rel="noopener noreferrer">
              <MessageSquareText className="mr-2 h-4 w-4" />
              <span>Feedback</span>
              <NewTabHint />
            </a>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={handleLogout} className='cursor-pointer'>
            <LogOut className="mr-2 h-4 w-4" />
            <span>Log out</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <CreateOrgDialog open={createOrgOpen} onOpenChange={setCreateOrgOpen} />
      {/* This menu is app-wide: only on the board, where the filters are on
          screen, does the export default to applying them. */}
      <ExportCsvDialog
        open={exportOpen}
        onOpenChange={setExportOpen}
        applyFiltersByDefault={pathname === '/tracker'}
      />
      <SettingsDialog tab={settingsTab} onTabChange={setSettingsTab} />
      <OrganizationDialog tab={orgTab} onTabChange={setOrgTab} />
    </>
  );
}
