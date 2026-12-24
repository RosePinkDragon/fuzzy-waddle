/** #258: the short hold on a board's letter keys and power-ups, on the fake timers' clock. */
import { MOTION } from '@/themes/motion';

import { guardTaps, tapsGuarded } from '../tapGuard';

const TAPPED = 10_000_000;

beforeEach(() => {
  jest.useFakeTimers({ now: TAPPED });
});
afterEach(() => {
  jest.useRealTimers();
});

it(`holds for ${MOTION.tapGuardMs}ms from the last tap, then lets go`, () => {
  expect(tapsGuarded()).toBe(false);
  guardTaps();
  expect(tapsGuarded()).toBe(true);
  jest.setSystemTime(TAPPED + MOTION.tapGuardMs - 1);
  expect(tapsGuarded()).toBe(true);
  jest.setSystemTime(TAPPED + MOTION.tapGuardMs);
  expect(tapsGuarded()).toBe(false);
});

it('lets go when the device clock is set back, rather than staying on until it catches up', () => {
  guardTaps();
  jest.setSystemTime(TAPPED - 60 * 60 * 1000);
  expect(tapsGuarded()).toBe(false);
});
