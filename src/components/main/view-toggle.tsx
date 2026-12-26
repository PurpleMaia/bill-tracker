'use client';

import { CalendarDaysIcon, KanbanSquareIcon, Table, Users2Icon } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useKanbanBoard } from '@/hooks/contexts/kanban-board-context';
import { useAuth } from '@/hooks/contexts/auth-context';
import { useTrack } from '@/hooks/use-track';
import { cn } from '@/lib/core/utils';

const VIEW_META = {
  kanban: { label: 'Kanban', Icon: KanbanSquareIcon, beta: false },
  spreadsheet: { label: 'Spreadsheet', Icon: Table, beta: false },
  calendar: { label: 'Calendar', Icon: CalendarDaysIcon, beta: true },
  admin: { label: 'Admin', Icon: Users2Icon, beta: false },
} as const;

type ViewId = keyof typeof VIEW_META;

/**
 * Board view switcher. `compact` renders icon-only triggers (with accessible
 * labels) for tight spots like the mobile board header.
 */
export function ViewToggle({ compact = false }: { compact?: boolean }) {
  const { view: currentView, setView } = useKanbanBoard();
  const { user, activeTenant } = useAuth();
  const track = useTrack();

  const orgRole = activeTenant?.orgRole;
  const views: ViewId[] =
    user && orgRole === 'admin'
      ? ['kanban', 'spreadsheet', 'calendar', 'admin']
      : ['kanban', 'spreadsheet', 'calendar'];

  return (
    <Tabs
      value={views.some((v) => v === currentView) ? currentView : 'kanban'}
      onValueChange={(v) => {
        setView(v as ViewId | 'supervisor');
        track('tracker_view_changed', { view: v });
      }}
      className="rounded-md"
    >
      {/* Same pill-in-a-tray look as the Take Action and Community sub-navs.
          The Tabs base is an underline style, so every part is set here. */}
      <TabsList className="h-10 items-center gap-0 rounded-md border-0 bg-secondary p-1 shadow-sm">
        {views.map((v) => {
          const { label, Icon, beta } = VIEW_META[v];
          const viewName = `${label} view${beta ? ' (beta)' : ''}`;
          return (
            <TabsTrigger
              key={v}
              value={v}
              aria-label={compact ? viewName : undefined}
              title={compact ? viewName : undefined}
              className={cn(
                'mb-0 rounded-sm border-b-0 py-1.5 font-medium text-secondary-foreground transition-all hover:bg-white/50',
                'data-[state=active]:bg-primary data-[state=active]:font-medium data-[state=active]:text-white data-[state=active]:shadow-sm',
                compact ? 'px-2' : 'px-2.5 lg:px-3',
              )}
            >
              <Icon className={compact ? 'h-5 w-5' : 'mr-1.5 h-4 w-4'} aria-hidden="true" />
              {!compact && label}
              {!compact && beta && (
                <span className="ml-1.5 rounded-full border border-current px-1.5 text-[10px] font-semibold uppercase leading-4 tracking-wide opacity-80">
                  Beta
                </span>
              )}
            </TabsTrigger>
          );
        })}
      </TabsList>
    </Tabs>
  );
}
