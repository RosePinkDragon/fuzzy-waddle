/**
 * The PostHog project that receives anonymous play events (#264). The `phc_` key is public by design:
 * it can send events and can't read them. An empty key turns analytics off.
 */
export const ANALYTICS: { key: string; region: 'us' | 'eu' } = {
  key: 'phc_y4aXCUCgX6JmJwNqiag7RTMyddS4NPXEuLZiBEoeCenX',
  region: 'us',
};
