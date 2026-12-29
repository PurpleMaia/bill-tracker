import { auth } from '@/lib/auth/session';
import { SendToLogin } from './send-to-login';

/**
 * Wraps the pages that need an account, from each section's layout.tsx. Signed-out
 * visitors go to the login page and come back here afterwards. This only decides
 * what is shown: the data behind these pages is protected by the auth guards.
 */
export async function MembersOnly({ children }: { children: React.ReactNode }) {
  return (await auth()) ? <>{children}</> : <SendToLogin />;
}
