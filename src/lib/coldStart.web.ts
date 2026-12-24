/**
 * Web only (#113): `public/index.html` draws the hero beside `#root` before any JavaScript runs, so React never
 * redraws it and nothing jumps. The app leaves it there until its fonts are in, then moves in as it fades.
 */

export const COLD_VIEW: string | null = 'cold';

/** Fades the hero out over `ms`, then removes it. Safe to call again. */
export function leaveColdStart(ms: number): void {
  const picture = document.getElementById('cold-start');
  if (!picture) return;
  picture.style.transition = `opacity ${ms}ms linear`;
  picture.style.opacity = '0';
  setTimeout(() => picture.remove(), ms);
}
