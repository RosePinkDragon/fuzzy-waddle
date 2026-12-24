import { fireEvent, screen } from '@testing-library/react-native';

import { MOTION } from '@/themes/motion';

/** Accepts a challenge as if `MOTION.tapGuardMs` ago, so the board takes taps at once (#262). */
export async function acceptChallenge() {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(Date.now() - MOTION.tapGuardMs);
  await fireEvent.press(screen.getByTestId('accept-challenge'));
  clock.mockRestore();
}
