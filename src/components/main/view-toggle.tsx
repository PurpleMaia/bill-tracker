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
      value={currentView}
      onValueChange={(v) => {
        setView(v as ViewId | 'supervisor');
        track('tracker_view_changed', { view: v });
      }}
      className="rounded-md"
    >
      <TabsList className="h-10 gap-0 rounded-md border border-rule-strong bg-paper-raised p-0">
        {views.map((v) => {
          const { label, Icon, beta } = VIEW_META[v];
          const viewName = `${label} view${beta ? ' (beta)' : ''}`;
          return (
            <TabsTrigger
              key={v}
              value={v}
              aria-label={compact ? viewName : undefined}
              title={compact ? viewName : undefined}
              className="mb-0 border-b-0 px-3 font-medium text-muted-foreground data-[state=active]:bg-ulu data-[state=active]:font-medium data-[state=active]:text-paper-raised"
            >
              <Icon className={cn('h-5 w-5', !compact && 'mr-2')} />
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
