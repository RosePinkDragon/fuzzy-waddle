/**
 * Native stand-in for the web-only page colour (`BrowserColor.web.tsx`). A phone app has no browser
 * bars and no `document`, so this renders nothing and must never touch one. Expo resolves the
 * `.web.tsx` file on web.
 */
export function BrowserColor(props: { color: string }): null {
  return null;
}
