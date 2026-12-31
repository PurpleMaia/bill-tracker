import KanbanBoardSkeleton from '@/components/kanban/skeletons/skeleton-board';
import { Bone, Bones } from '@/components/ui/bone';

/** An organization's board while it loads: the header, the search row and the columns, in place. */
export function BoardLoading() {
  return (
    <div className="flex h-full min-h-0 flex-col" aria-busy="true">
      <div className="h-[61px] shrink-0 border-b border-olive/30 bg-olive-soft px-4 py-2 md:h-[69px] md:py-3">
        <Bones className="flex items-center gap-3">
          <Bone className="h-10 w-10 rounded-full" />
          <Bone className="h-4 w-48" />
        </Bones>
      </div>
      <div className="h-[57px] shrink-0 border-b border-rule bg-paper-raised" />
      <div className="min-h-0 w-full flex-1 overflow-hidden p-2 md:p-4">
        <KanbanBoardSkeleton />
      </div>
    </div>
  );
}
