import { ArrowLeft } from 'lucide-react';
import { Bone, Bones } from '@/components/ui/bone';
import { Button } from '@/components/ui/button';

/** The writer's (and contact page's) shape while the bill loads: header, side panel, first line, body. */
export function WriterSkeleton({ title = 'Testimony', onBack }: { title?: string; onBack?: () => void }) {
  return (
    <div className="flex h-dvh flex-col" aria-busy="true">
      <header className="flex min-h-14 shrink-0 items-center gap-2 border-b px-4">
        <Button variant="ghost" size="sm" className="-ml-2 px-2" onClick={onBack} aria-label="Back">
          <ArrowLeft />
          <span className="hidden sm:inline">Back</span>
        </Button>
        <h1 className="text-base font-bold">{title}</h1>
      </header>
      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-[300px] shrink-0 border-r bg-paper-sunk/50 p-4 md:block lg:w-[340px]">
          <Bones className="space-y-3">
            <Bone className="h-4 w-1/3" />
            <Bone className="h-4 w-full" />
            <Bone className="h-4 w-4/5" />
            <Bone className="mt-6 h-4 w-1/3" />
            <Bone className="h-20 w-full" />
          </Bones>
        </aside>
        <div className="flex-1">
          <Bones className="mx-auto max-w-3xl space-y-4 px-4 py-4 sm:px-6 sm:py-6">
            <Bone className="h-[72px] w-full rounded-xl" />
            <Bone className="h-10 w-full sm:w-80" />
            <Bone className="h-[50vh] w-full rounded-xl" />
          </Bones>
        </div>
      </div>
    </div>
  );
}
