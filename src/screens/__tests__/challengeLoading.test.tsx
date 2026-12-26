/** #113: the challenge route never renders nothing while it resolves, which would leave another colour showing. */
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import ChallengeRoute from '@/app/c/[wordId]';
import { THEMES } from '@/themes/themes';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({
  useRouter: () => ({ dismissTo: jest.fn() }),
  useLocalSearchParams: () => ({ wordId: 'khana-001' }),
}));
jest.mock('@/hooks/useChallenge', () => ({ useChallenge: () => ({ run: { current: null, status: 'playing' } }) }));
jest.mock('@/hooks/useChallengeShare', () => ({ useChallengeShare: () => ({ share: jest.fn(), prompt: null }) }));
jest.mock('@/lib/analytics', () => ({ challengeOpened: jest.fn() }));

jest.setTimeout(30000);

it("shows the word's own background until the game is there", async () => {
  await render(<ChallengeRoute />);
  const placeholder = screen.getByTestId('challenge-loading') as unknown as { props: { style: never } };
  expect((StyleSheet.flatten(placeholder.props.style) as { backgroundColor?: string }).backgroundColor).toBe(THEMES.khana.colors.bg);
});
