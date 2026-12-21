import { Analytics } from '@vercel/analytics/react';

/** Web only: mounts the Vercel Analytics script. The native file renders nothing. */
export function WebAnalytics() {
  return <Analytics />;
}
