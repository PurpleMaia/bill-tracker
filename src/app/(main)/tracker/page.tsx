'use client';

import { ProtectedKanbanBoardOrSpreadsheet } from '@/components/kanban/protected-kanban-board';
import { AdminDashboard } from '@/components/admin/admin-dashboard';
import { SupervisorDashboard } from '@/components/supervisor/supervisor-dashboard';
import { useKanbanBoard } from '@/hooks/contexts/kanban-board-context';
import { useAuth } from '@/hooks/contexts/auth-context';
import { LoginWall } from '@/components/auth/login-wall';
import KanbanBoardSkeleton from '@/components/kanban/skeletons/skeleton-board';

export default function YourBills() {
  const { view } = useKanbanBoard();
  const { user, loading, activeTenant } = useAuth();
  // Switching to an organization you don't run leaves this view for the board.
  const showAdmin = view === 'admin' && activeTenant?.orgRole === 'admin';

  // Never paint a blank frame while the session resolves — the default view
  // is the board, so its skeleton is the closest guess at the final layout
  if (loading) {
    return (
      <div className="min-h-0 w-full flex-1 overflow-hidden p-2 md:p-4">
        <KanbanBoardSkeleton />
      </div>
    );
  }

  // The header brand is not a heading, so the page names itself (sr-only:
  // the board and dashboards already make the context visually obvious).
  const title = !user
    ? 'Your Tracker'
    : showAdmin
      ? 'Admin'
      : view === 'supervisor'
        ? 'Supervisor dashboard'
        : 'Your Tracker';

  return (
    <>
      <h1 className="sr-only">{title}</h1>
      {!user ? (
        <LoginWall />
      ) : showAdmin ? (
        <AdminDashboard />
      ) : view === 'supervisor' ? (
        <SupervisorDashboard />
      ) : (
        <ProtectedKanbanBoardOrSpreadsheet />
      )}
    </>
  );
}
