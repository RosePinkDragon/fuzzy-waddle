/**
 * #113: the first screen moves in from the cold start. The real root layout runs with the web's cold view and
 * fonts that come in when the test says so; the routes stand in, each built as the real one is (a
 * `ViewTransition` of its own around a run or challenge screen).
 */
import { act, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Platform, StyleSheet } from 'react-native';

import RootLayout from '@/app/_layout';
import { Screen } from '@/components/Screen';
import { TransitionLayers, ViewTransition } from '@/components/transition';
import { moveStore } from '@/lib/transition';
import { DEFAULT_TRANSITION } from '@/themes/motion';
import { THEMES } from '@/themes/themes';

const mockLeave = jest.fn();
jest.mock('@/lib/coldStart', () => ({ COLD_VIEW: 'cold', leaveColdStart: (ms: number) => mockLeave(ms) }));
let mockSetFonts: (state: [boolean, Error | null]) => void;
jest.mock('expo-font', () => ({
  ...jest.requireActual('expo-font'),
  useFonts: () => {
    const [state, set] = jest.requireActual('react').useState([false, null]);
    mockSetFonts = set;
    return state;
  },
}));

// No scene is drawn here; `expo-router/testing-library` can't load them all.
jest.mock('@/themes/scenes/filmy/FilmyGame', () => ({ FilmyGame: () => null, filmyGameLabel: () => '' }));
jest.mock('@/themes/scenes/cricket/CricketGame', () => ({
  CricketGame: () => null,
  cricketGameLabel: () => '',
  cricketLoseLabel: () => '',
  cricketStatus: () => null,
}));
jest.mock('@/themes/scenes/cricket/CricketFail', () => ({ CricketFlop: () => null }));
jest.mock('@/themes/scenes/cricket/CricketGround', () => ({ CricketStadium: () => null }));
jest.mock('@/themes/scenes/khana/KhanaGame', () => ({ KhanaGame: () => null, KhanaBackdrop: () => null, khanaGameLabel: () => '' }));
jest.mock('@/themes/scenes/khana/KhanaFail', () => ({ KhanaFlop: () => null }));
jest.mock('@/themes/scenes/safar/SafarGame', () => ({ SafarGame: () => null, safarGameLabel: () => '' }));
jest.mock('@/themes/scenes/safar/SafarFail', () => ({ SafarFlop: () => null }));
jest.mock('@/themes/scenes/safar/SafarValley', () => ({ SafarBackdrop: () => null }));
jest.mock('@/themes/scenes/tyohar/TyoharGame', () => ({ TyoharGame: () => null, tyoharGameLabel: () => '' }));
jest.mock('@/themes/scenes/tyohar/Mohalla', () => ({ TyoharBackdrop: () => null }));
jest.mock('@/themes/scenes/tyohar/TyoharFail', () => ({ TyoharFlop: () => null }));
jest.mock('@/themes/scenes/tyohar/Fireworks', () => ({ TyoharSky: () => null }));

jest.setTimeout(40000);

const layout = {
  _layout: RootLayout,
  index: () => <Screen theme={THEMES.filmy} testID="first">{null}</Screen>,
  // A run still loading: its view has no name yet.
  'play/[theme]': () => (
    <ViewTransition view={null} color={THEMES.safar.colors.bg}>
      <TransitionLayers color={THEMES.safar.colors.bg} testID="first" />
    </ViewTransition>
  ),
  // The challenge's landing: a named view.
  'c/[wordId]': () => (
    <ViewTransition view="landing" color={THEMES.khana.colors.bg}>
      <Screen theme={THEMES.khana} testID="first">
        {null}
      </Screen>
    </ViewTransition>
  ),
};

type Node = { children: { props: { style: never } }[] };
const styleOf = (part: 0 | 1) => {
  const node = screen.getByTestId('first') as unknown as Node;
  return StyleSheet.flatten(node.children[part].props.style) as { opacity: number; backgroundColor?: string };
};
const background = () => styleOf(0).opacity;
const content = () => styleOf(1).opacity;
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
const { swapMs, inEndMs } = DEFAULT_TRANSITION.betweenThemes;

// The web build's animations run on the JS side, where their values can be read.
const os = Platform.OS;
beforeEach(() => {
  Platform.OS = 'web';
  mockLeave.mockClear();
});
afterEach(() => {
  Platform.OS = os;
  moveStore.settle();
});

it.each([
  ['/', 'filmy'],
  ['/play/safar', 'safar'],
  ['/c/khana-001', 'khana'],
] as const)('moves into %s from the cold start, in the %s colour from the swap on', async (url, theme) => {
  await renderRouter(layout, { initialUrl: url });
  expect(screen.getByTestId('cold-start')).toBeTruthy();
  expect(screen.queryByTestId('first')).toBeNull();
  expect(mockLeave).not.toHaveBeenCalled();

  await act(async () => mockSetFonts([true, null]));
  // The picture goes as the background swaps.
  expect(mockLeave).toHaveBeenLastCalledWith(swapMs);
  expect(screen.getByTestId('cold-start', { includeHiddenElements: true })).toBeTruthy();
  expect([background(), content()]).toEqual([0, 0]);
  expect(styleOf(0).backgroundColor).toBe(THEMES[theme].colors.bg);

  await wait(swapMs + 20);
  expect(background()).toBe(1);
  expect(content()).toBeGreaterThan(0);
  expect(content()).toBeLessThan(1);

  await wait(inEndMs);
  expect(content()).toBe(1);
  expect(screen.queryByTestId('cold-start', { includeHiddenElements: true })).toBeNull();
});

it('goes on, and takes the picture away, when the fonts fail', async () => {
  await renderRouter(layout, { initialUrl: '/' });
  await act(async () => mockSetFonts([false, new Error('no fonts')]));
  expect(mockLeave).toHaveBeenLastCalledWith(swapMs);
  await wait(inEndMs + 20);
  expect(content()).toBe(1);
});
