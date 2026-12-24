/** #225: what the lost-word screens hand to Tyohar's picture and line. */
import { flopDelayMs } from '@/game/config';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import ChallengeRoute from '@/app/c/[wordId]';
import { themeCopy } from '@/copy/strings';
import { ALL_WORDS } from '@/data/words';
import { ALPHABET, lettersOf } from '@/game/answer';
import { word } from '@/game/__tests__/helpers';
import { beginWord, startRun } from '@/game/run';
import { transitionMs } from '@/lib/transition';
import { DEFAULT_TRANSITION } from '@/themes/motion';
import { THEMES } from '@/themes/themes';

import { acceptChallenge } from './acceptChallenge';
import { FlopView } from '../FlopView';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
// Nothing runs along the fuse, which the Reanimated stand-in can't pose.
jest.mock('@/lib/reducedMotion', () => ({ reducedMotion: { get: () => true, subscribe: () => () => {} } }));
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
}));

afterEach(() => {
  jest.useRealTimers();
});

/** The bowls on show of one kind: a path starts each with its own `M`. */
const bowls = (id: string): number => {
  const count = (node: unknown): number => {
    if (!node || typeof node !== 'object') return 0;
    if (Array.isArray(node)) return node.reduce((sum: number, n) => sum + count(n), 0);
    const { props, children } = node as { props: Record<string, unknown>; children: unknown[] | null };
    if (props.fillOpacity === 0) return 0;
    return (props.testID === id ? [...String(props.d).matchAll(/M/g)].length : 0) + count(children);
  };
  return count(screen.toJSON());
};

describe('a lost Tyohar challenge', () => {
  it('shows the nine diyas its game did', async () => {
    const lost = ALL_WORDS.find((w) => w.category === 'tyohar' && w.difficulty === 'hard')!;
    mockParams = { wordId: lost.id };
    await render(<ChallengeRoute />);
    await acceptChallenge();
    // A hard word has 5 lives.
    const wrong = ALPHABET.filter((l) => !lettersOf(lost.answer).has(l));
    for (const l of wrong.slice(0, 4)) await fireEvent.press(screen.getByTestId(`key-${l}`));
    jest.useFakeTimers();
    await fireEvent.press(screen.getByTestId(`key-${wrong[4]}`));
    await act(async () => void jest.advanceTimersByTime(flopDelayMs('tyohar')));
    expect(screen.getByTestId('challenge-result')).toBeTruthy();
    // Past the move into it, when the board and its diyas are gone (#258).
    await act(async () => void jest.advanceTimersByTime(transitionMs(DEFAULT_TRANSITION)));
    expect([bowls('diya-used'), bowls('diya-locked')]).toEqual([5, 4]);
  });
});

describe('the game-over line', () => {
  it.each([
    ['tyohar', 24, 1],
    ['filmy', 26, undefined],
  ] as const)('is set for %s at %i, growing with large text only where it has room', async (id, size, most) => {
    const run = { ...beginWord(startRun(id, 'medium'), { ...word('PATAKHA'), category: id }, false), status: 'over' as const };
    await render(
      <FlopView
        theme={THEMES[id]}
        run={run}
        best={null}
        isNewBest={false}
        onRestart={jest.fn()}
        onGoHome={jest.fn()}
        onBack={jest.fn()}
        share={jest.fn()}
        runMode="classic"
      />,
    );
    const line = screen.getByText(themeCopy[id].flopLine);
    expect(line).toHaveStyle({ fontSize: size });
    expect(line.props.maxFontSizeMultiplier).toBe(most);
  });
});
