/**
 * Web only: colours the page behind the browser's own bars to match the screen on show. Safari's
 * glass toolbar tints from the html/body background; older Safari and Chrome on Android read
 * `theme-color`, so both are set. The first paint's defaults are in `public/index.html` and
 * `web.themeColor` in `app.config.ts`, both Filmy's background.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { backdropForPath } from '@/themes/themes';

/**
 * One claim per focused screen; the newest wins. A list, not one value: on a push the new screen
 * claims before the old one lets go, and that release must not undo the new colour.
 */
const claims: { color: string }[] = [];

function paint() {
  const color = claims[claims.length - 1]?.color ?? backdropForPath(undefined);
  document.documentElement.style.backgroundColor = color;
  document.body.style.backgroundColor = color;
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.setAttribute('content', color));
}

export function BrowserColor({ color }: { color: string }): null {
  useFocusEffect(
    useCallback(() => {
      const claim = { color };
      claims.push(claim);
      paint();
      return () => {
        claims.splice(claims.indexOf(claim), 1);
        paint();
      };
    }, [color]),
  );
  return null;
}
