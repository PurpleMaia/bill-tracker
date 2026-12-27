import { redirect } from 'next/navigation';
import { TESTIMONY_HREF } from '@/lib/take-action/routes';

/** Hearings used to be a list of its own; they now lead To write. */
export default function TestimonyHearingsPage() {
  redirect(TESTIMONY_HREF);
}
