import { Analytics, type BeforeSendEvent } from '@vercel/analytics/react';

/** A challenge link names its sender (`from`) and its word, so it is reported as plain `/c` (#264). */
function withoutChallenge(event: BeforeSendEvent): BeforeSendEvent {
  return { ...event, url: event.url.replace(/^((?:[a-z]+:\/\/[^/?#]*)?)\/c(?:[/?#].*)?$/i, '$1/c') };
}

/** Web only: mounts the Vercel Analytics script. The native file renders nothing. */
export function WebAnalytics() {
  return <Analytics beforeSend={withoutChallenge} />;
}
