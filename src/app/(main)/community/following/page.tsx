import { Suspense } from 'react';
import { CommunityFollowing } from '@/components/boards/community-list';

export default function FollowingPage() {
  return (
    <div className="h-full overflow-y-auto p-4 pb-12">
      <Suspense fallback={null}>
        <CommunityFollowing />
      </Suspense>
    </div>
  );
}
