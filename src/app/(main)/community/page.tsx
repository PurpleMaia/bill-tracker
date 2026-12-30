import { Suspense } from 'react';
import { CommunityBrowse } from '@/components/boards/community-list';

export default function CommunityPage() {
  return (
    // h-full makes this div the page's real scroller (main stops overflowing),
    // which the list's scroll-to-top button attaches to.
    <div className="h-full overflow-y-auto p-4 pb-12">
      {/* An open bill lives in the URL, and useSearchParams needs a boundary. */}
      <Suspense fallback={null}>
        <CommunityBrowse />
      </Suspense>
    </div>
  );
}
