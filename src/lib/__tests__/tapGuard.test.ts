/** #258: the short hold on a board's buttons, on the fake timers' clock. */
import { MOTION } from '@/themes/motion';

import { guardTaps, tapsGuarded } from '../tapGuard';

const TAPPED = 10_000_000;

beforeEach(() => {
  jest.useFakeTimers({ now: TAPPED });
});
afterEach(() => {
  jest.useRealTimers();
});

it(`holds the guarded buttons, and no others, for ${MOTION.tapGuardMs}ms`, () => {
  guardTaps('keys');
  expect(tapsGuarded('keys')).toBe(true);
  expect(tapsGuarded('powerUps')).toBe(false);
  jest.setSystemTime(TAPPED + MOTION.tapGuardMs - 1);
  expect(tapsGuarded('keys')).toBe(true);
  jest.setSystemTime(TAPPED + MOTION.tapGuardMs);
  expect(tapsGuarded('keys')).toBe(false);
});

it('lets go when the device clock is set back, rather than staying on until it catches up', () => {
  guardTaps('keys');
  guardTaps('powerUps');
  jest.setSystemTime(TAPPED - 60 * 60 * 1000);
  expect(tapsGuarded('keys')).toBe(false);
  expect(tapsGuarded('powerUps')).toBe(false);
});
