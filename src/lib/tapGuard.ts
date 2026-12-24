/**
 * The one exception to an arriving board taking taps at once (#258, #262): the second tap of a double tap must not
 * spend a life or a power-up on the board its first tap brought up. Whatever opens a board under the finger calls
 * `guardTaps`; the board asks `tapsGuarded` before it acts. Module state, because the two can be on different
 * routes. Plain TypeScript, no React.
 */
import { MOTION } from '@/themes/motion';

let until = 0;

/** The board's letter keys and power-ups ignore taps for the next `MOTION.tapGuardMs`. */
export function guardTaps(): void {
  until = Date.now() + MOTION.tapGuardMs;
}

export function tapsGuarded(): boolean {
  const left = until - Date.now();
  // Never more than its own length: a device clock set back must not leave the buttons dead.
  return left > 0 && left <= MOTION.tapGuardMs;
}
