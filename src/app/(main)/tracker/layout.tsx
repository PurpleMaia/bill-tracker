import { MembersOnly } from '@/components/auth/members-only';

export default function MembersOnlyLayout({ children }: { children: React.ReactNode }) {
  return <MembersOnly>{children}</MembersOnly>;
}
