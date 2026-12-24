/**
 * The one exception to the arriving screen taking taps at once (#258): the second tap of a double tap must not
 * spend a life or a power-up on the board its first tap brought up. The button guards its own tap; the board
 * asks before it acts. Module state, because the two can be on different routes. Plain TypeScript, no React.
 */
import { MOTION } from '@/themes/motion';

export type GuardedButtons = 'keys' | 'powerUps';

const until: Record<GuardedButtons, number> = { keys: 0, powerUps: 0 };

/** `buttons` ignore taps for the next `MOTION.tapGuardMs`. */
export function guardTaps(buttons: GuardedButtons): void {
  until[buttons] = Date.now() + MOTION.tapGuardMs;
}

export function tapsGuarded(buttons: GuardedButtons): boolean {
  const left = until[buttons] - Date.now();
  // Never more than its own length: a device clock set back must not leave the buttons dead.
  return left > 0 && left <= MOTION.tapGuardMs;
}
