/**
 * #169: a challenge result's "Play a full run" goes to the home with the category (`/?play=<category>`), not
 * to a play route. The home reads the param (the new home, #170); until then it is ignored and the link
 * still lands on a valid screen. The challenge route never starts or opens a run itself.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';

import ChallengeRoute from '@/app/c/[wordId]';
import { ALL_WORDS } from '@/data/words';
import { lettersOf } from '@/game/answer';
import { THEME_ORDER } from '@/themes/themes';

import { acceptChallenge } from './acceptChallenge';

let mockParams: Record<string, string> = {};
const mockRouter = { push: jest.fn(), dismissTo: jest.fn() };
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  Redirect: () => null,
}));

jest.setTimeout(30000);
beforeEach(() => jest.clearAllMocks());

describe('Play a full run on a challenge result', () => {
  it.each(THEME_ORDER)('goes to /?play=%s after a solved challenge', async (category) => {
    const word = ALL_WORDS.find((w) => w.category === category)!;
    mockParams = { wordId: word.id, from: 'Asha' };
    await render(<ChallengeRoute />);
    await acceptChallenge();
    for (const letter of lettersOf(word.answer)) await fireEvent.press(screen.getByTestId(`key-${letter}`));
    await fireEvent.press(await screen.findByTestId('full-run'));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith(`/?play=${category}`);
    expect(mockRouter.push).not.toHaveBeenCalled();
  });
});
