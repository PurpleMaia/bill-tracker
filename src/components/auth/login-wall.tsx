import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { NoteCard } from '@/components/ui/note-card';
import { LoginLink } from './login-link';

/** Your Tracker for someone who isn't logged in. */
export function LoginWall() {
  return (
    <div className="flex justify-center px-4 py-16 sm:py-24">
      <NoteCard
        title="Log in to see your tracker"
        actions={
          <>
            <Button asChild><LoginLink>Log in</LoginLink></Button>
            <Button asChild variant="outline"><Link href="/find-bills">Find bills first</Link></Button>
          </>
        }
      >
        It keeps the bills you follow in one place, with their hearings and what to do next.
      </NoteCard>
    </div>
  );
}
