/** #264: opening a challenge link is reported from the route, once per mount and never for a bad link. */
import { render } from '@testing-library/react-native';

import ChallengeRoute from '@/app/c/[wordId]';
import { challengeOpened } from '@/lib/analytics';

let mockParams: { wordId: string; from?: string } = { wordId: 'khana-001' };
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({
  useRouter: () => ({ dismissTo: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@/hooks/useChallenge', () => ({ useChallenge: () => ({ run: { current: null, status: 'playing' } }) }));
jest.mock('@/hooks/useChallengeShare', () => ({ useChallengeShare: () => ({ share: jest.fn(), prompt: null }) }));
jest.mock('@/lib/analytics', () => ({ challengeOpened: jest.fn() }));

jest.setTimeout(30000);

beforeEach(() => jest.clearAllMocks());

it('reports the word and category once, not again on a re-render, and never the sender', async () => {
  mockParams = { wordId: 'khana-001', from: 'Ravi' };
  const view = await render(<ChallengeRoute />);
  await view.rerender(<ChallengeRoute />);
  expect(jest.mocked(challengeOpened).mock.calls).toEqual([['khana-001', 'khana']]);
});

it('reports nothing for a bad link', async () => {
  mockParams = { wordId: 'no-such-word' };
  await render(<ChallengeRoute />);
  expect(challengeOpened).not.toHaveBeenCalled();
});
