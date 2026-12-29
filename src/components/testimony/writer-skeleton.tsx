'use client';

import { useEffect, useLayoutEffect, useState, type CSSProperties } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Bone, Bones } from '@/components/ui/bone';
import { Button } from '@/components/ui/button';

/** The writer's (and contact page's) shape while the bill loads: header, side panel, first line, body. */
/** The last skeleton shown: when it first appeared, and when it left (null while it is up). */
let last: { since: number; left: number | null } | null = null;
/** React can remove one skeleton a moment before it adds the next. */
const HANDOVER_MS = 100;
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * The route's loading.tsx shows this first, then the page shows its own while the
 * bill loads. The second carries on from where the first was, so it reads as one
 * skeleton instead of fading in twice.
 */
function useBoneAge(): CSSProperties {
  const [age, setAge] = useState(0);
  useBeforePaint(() => {
    const now = performance.now();
    const carriesOn = last && (last.left === null || now - last.left < HANDOVER_MS);
    const shown = { since: carriesOn && last ? last.since : now, left: null as number | null };
    last = shown;
    setAge(Math.round(now - shown.since));
    return () => {
      shown.left = performance.now();
    };
  }, []);
  return { '--bone-age': `${age}ms` } as CSSProperties;
}

export function WriterSkeleton({ title = 'Testimony', onBack }: { title?: string; onBack?: () => void }) {
  const age = useBoneAge();
  return (
    <div className="flex h-dvh flex-col" aria-busy="true" style={age}>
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
