/**
 * Native stand-in for the web-only analytics mount (`WebAnalytics.web.tsx`).
 * `@vercel/analytics` reads `document` at runtime and crashes a release build on Android,
 * so native never imports it. Expo resolves the `.web.tsx` file on web.
 */
export function WebAnalytics(): null {
  return null;
}
