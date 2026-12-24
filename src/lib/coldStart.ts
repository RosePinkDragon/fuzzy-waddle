/**
 * The cold start (#113). On native the splash screen covers the app until the fonts are in, so there is no
 * view to leave and nothing to take away. The web has its own: `coldStart.web.ts`.
 */

/** The root layout's view before the fonts are in; null is a placeholder nothing moves from. */
export const COLD_VIEW: string | null = null;

/** Takes the picture drawn before the app's JavaScript away, over `ms`. */
export function leaveColdStart(_ms: number): void {}
