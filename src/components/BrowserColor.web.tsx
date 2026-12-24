/**
 * Web only: colours the page behind the browser's own bars to match the screen on show. Safari's
 * glass toolbar tints from the html/body background; older Safari and Chrome on Android read
 * `theme-color`, so both are set. The first paint's defaults are in `public/index.html` and
 * `web.themeColor` in `app.config.ts`, both Filmy's background.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { transitionFor } from '@/lib/transition';
import type { ScreenTransition } from '@/themes/motion';
import { backdropForPath } from '@/themes/themes';

/**
 * One claim per focused screen; the newest wins. A list, not one value: on a push the new screen
 * claims before the old one lets go, and that release must not undo the new colour.
 */
const claims: { color: string }[] = [];
/** The colour the page has: at first what `public/index.html` gave it, which follows a play link's theme (#113). */
let painted = backdropForPath(globalThis.location?.pathname);
let pending: ReturnType<typeof setTimeout> | undefined;

/** A new colour waits for the move's swap (#257), so the bars change with the screen, not before it. */
function paint(delayMs: number) {
  if (pending) clearTimeout(pending);
  pending = undefined;
  const color = claims[claims.length - 1]?.color ?? backdropForPath(undefined);
  const apply = () => {
    painted = color;
    document.documentElement.style.backgroundColor = color;
    document.body.style.backgroundColor = color;
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.setAttribute('content', color));
  };
  if (color === painted) apply();
  else pending = setTimeout(apply, delayMs);
}

export function BrowserColor({ color, transition }: { color: string; transition?: ScreenTransition }): null {
  const delayMs = transitionFor(transition, useReduceMotion()).betweenThemes.swapMs;
  useFocusEffect(
    useCallback(() => {
      const claim = { color };
      claims.push(claim);
      paint(delayMs);
      return () => {
        claims.splice(claims.indexOf(claim), 1);
        paint(delayMs);
      };
    }, [color, delayMs]),
  );
  return null;
}
