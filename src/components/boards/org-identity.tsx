import { initials } from '@/lib/boards/community';
import { cn } from '@/lib/core/utils';

/** An organization's initials in a circle. Decorative: its name is always beside it. */
export function OrgInitials({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary font-display text-[15px] font-bold text-primary-foreground', className)}
    >
      {initials(name)}
    </span>
  );
}

export function VisibilityPill({ isPublic }: { isPublic: boolean }) {
  return (
    <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-[13px] font-semibold leading-[18px]', isPublic ? 'bg-kalo-100 text-kalo' : 'bg-lehua-100 text-lehua')}>
      {isPublic ? 'Public' : 'Private'}
    </span>
  );
}

/** Whose board this is, above every organization's board. `children` are its buttons. */
export function OrgBoardHeader({ name, note, isPublic, children }: {
  name: string;
  /** What the organization does, or how your own board looks to others. */
  note: string;
  /** Only on your own board. */
  isPublic?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[68px] items-center gap-3 border-b border-olive/30 bg-olive-soft px-4 py-3">
      <OrgInitials name={name} className="h-10 w-10 text-sm" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2.5">
          <h1 className="line-clamp-2 font-display text-lg font-bold leading-[22px] md:truncate md:leading-6 tracking-[-0.01em]">{name}</h1>
          {isPublic !== undefined && <VisibilityPill isPublic={isPublic} />}
        </div>
        {note && <p className="line-clamp-2 text-sm md:line-clamp-1">{note}</p>}
      </div>
      {children}
    </div>
  );
}
