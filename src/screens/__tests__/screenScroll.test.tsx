/** #275: win, flop and challenge result scroll when they don't fit, so every button can be reached. */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ScrollView, StyleSheet } from 'react-native';

import ChallengeRoute from '@/app/c/[wordId]';
import { ALL_WORDS } from '@/data/words';
import { word } from '@/game/__tests__/helpers';
import { lettersOf } from '@/game/answer';
import { beginWord, startRun } from '@/game/run';
import { FlopView } from '@/screens/FlopView';
import { GameView } from '@/screens/GameView';
import { MilestoneView } from '@/screens/MilestoneView';
import { THEMES } from '@/themes/themes';

import { acceptChallenge } from './acceptChallenge';

let mockParams: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), dismissTo: jest.fn() }),
  useLocalSearchParams: () => mockParams,
  Redirect: () => null,
}));

jest.setTimeout(30000);

const noop = () => undefined;
const run = { ...beginWord(startRun('filmy', 'medium'), word('DO BIGHA ZAMEEN'), false), hits: 10, lastClub: null };
const challengeWord = ALL_WORDS.find((w) => w.category === 'filmy')!;

const solveChallenge = async () => {
  mockParams = { wordId: challengeWord.id };
  await render(<ChallengeRoute />);
  await acceptChallenge();
  for (const letter of lettersOf(challengeWord.answer)) await fireEvent.press(screen.getByTestId(`key-${letter}`));
  await screen.findByTestId('challenge-result');
};

const SCROLLING = {
  'milestone-screen': () => render(<MilestoneView theme={THEMES.filmy} run={run} runMode="classic" onKeepPlaying={noop} onBack={noop} share={noop} />),
  'flop-screen': () =>
    render(
      <FlopView theme={THEMES.filmy} run={run} runMode="classic" best={null} isNewBest={false} onRestart={noop} onGoHome={noop} onBack={noop} share={noop} />,
    ),
  'challenge-result': solveChallenge,
};

const scroller = (id: string) => screen.getByTestId(`${id}-scroll`);
const viewHeight = (id: string, height: number) =>
  fireEvent(scroller(id), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height } } });
const contentHeight = (id: string, height: number) => fireEvent(scroller(id), 'contentSizeChange', 390, height);
const scrolls = (id: string) => scroller(id).props.scrollEnabled as boolean;

describe.each(Object.keys(SCROLLING) as (keyof typeof SCROLLING)[])('%s', (id) => {
  beforeEach(() => SCROLLING[id]());

  it('stays still while only its 20px bottom padding would be out of view', async () => {
    await viewHeight(id, 700);
    for (const height of [700, 713, 720]) {
      await contentHeight(id, height);
      expect(scrolls(id)).toBe(false);
    }
  });

  it('scrolls as soon as anything above that padding would be cut', async () => {
    await viewHeight(id, 700);
    await contentHeight(id, 721);
    expect(scrolls(id)).toBe(true);
    // The 18px cut at 390x664 that was reported: that much past the screen, on top of the padding.
    await viewHeight(id, 664);
    await contentHeight(id, 664 + 18 + 20);
    expect(scrolls(id)).toBe(true);
  });

  it('can scroll until both heights are known', async () => {
    expect(scrolls(id)).toBe(true);
    await contentHeight(id, 713);
    expect(scrolls(id)).toBe(true);
  });
});

describe('a page that stops needing to scroll', () => {
  it('goes back to the top', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo');
    await SCROLLING['flop-screen']();
    await viewHeight('flop-screen', 664);
    await contentHeight('flop-screen', 760);
    // The mock's method is shared between tests.
    scrollTo.mockClear();
    await viewHeight('flop-screen', 844);
    expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });
    scrollTo.mockRestore();
  });
});

describe('screens that never scroll', () => {
  it('has no scroller on the challenge landing', async () => {
    mockParams = { wordId: challengeWord.id };
    await render(<ChallengeRoute />);
    expect(screen.getByTestId('challenge-landing')).toBeTruthy();
    expect(screen.queryByTestId('challenge-landing-scroll')).toBeNull();
  });

  it('has no scroller on the game', async () => {
    await render(<GameView theme={THEMES.filmy} run={run} mode="run" runMode="classic" onPress={noop} onPower={noop} powerEnabled={[false, false, false, false]} onBack={noop} />);
    expect(screen.queryByTestId(/-scroll$/)).toBeNull();
  });
});

describe('the scene in a page that scrolls', () => {
  it('is sized from the room left, not from its art', async () => {
    await SCROLLING['milestone-screen']();
    for (const id of ['win-scene', 'win-scene-box']) expect(StyleSheet.flatten(screen.getByTestId(id).props.style)).toMatchObject({ flexBasis: 0 });
  });
});
