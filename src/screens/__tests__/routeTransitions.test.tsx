/**
 * #257: moving between routes, through the real root layout (the JS stack and its options), with plain
 * screens standing in for the app's. The frames themselves are watched in a browser; this holds the wiring:
 * one move per tap, who takes taps, that going home is a move back, and what a run route's placeholder hands on.
 */
import { act, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { StyleSheet, Text } from 'react-native';

import RootLayout from '@/app/_layout';
import AdventureRoute from '@/app/play/adventure';
import ClassicRoute from '@/app/play/[theme]';
import { Screen } from '@/components/Screen';
import { moveMs, moveStore } from '@/lib/transition';
import { DEFAULT_TRANSITION } from '@/themes/motion';
import { THEMES } from '@/themes/themes';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
// The run routes and `RunScreen` are real; the board stands in as the themed `Screen` it is.
jest.mock('@/screens/GameView', () => {
  const { Screen } = jest.requireActual('@/components/Screen');
  return {
    GameView: ({ theme }: { theme: unknown }) => <Screen theme={theme} testID="game-screen" />,
  };
});
// Never shown here, and they need Reanimated, which this testing library can't load.
jest.mock('@/screens/MilestoneView', () => ({ MilestoneView: () => null }));
jest.mock('@/screens/FlopView', () => ({ FlopView: () => null }));
jest.mock('@/components/LoadingState', () => ({ LoadingState: () => null }));
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: () => [true, null] }));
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

const screenOf = (name: string, theme: keyof typeof THEMES) =>
  function Stub() {
    return (
      <Screen theme={THEMES[theme]} testID={name}>
        <Text>{name}</Text>
      </Screen>
    );
  };

const layout = {
  _layout: RootLayout,
  index: screenOf('home', 'filmy'),
  safar: screenOf('safar', 'safar'),
};

const go = (move: () => void) => act(async () => move());
/** Past the end of the move, and the frame after it that the stack tidies up in. */
const settle = () => act(async () => void jest.advanceTimersByTime(moveMs(false) * 2));

type Node = { props: { style?: unknown }; parent: Node | null };
/** Whether the screen takes taps. Hidden screens are asked for too: the one left is hidden from readers. */
const taps = (testID: string) => {
  const node = screen.getByTestId(testID, { includeHiddenElements: true }) as unknown as Node;
  return (StyleSheet.flatten(node.props.style as never) as { pointerEvents?: string }).pointerEvents;
};
const count = (testID: string) => screen.queryAllByTestId(testID, { includeHiddenElements: true }).length;
/** The screens in the order they are drawn: the last is on top. */
const drawn = () =>
  screen
    .queryAllByTestId(/^(home|safar)$/, { includeHiddenElements: true })
    .map((node) => (node as unknown as { props: { testID: string } }).props.testID);

afterEach(() => moveStore.settle());

it('keeps both screens through a push, the new one taking taps at once and the old one none', async () => {
  await renderRouter(layout, { initialUrl: '/' });
  await go(() => router.push('/safar'));
  expect(drawn()).toEqual(['home', 'safar']);
  expect(taps('safar')).toBe('auto');
  expect(taps('home')).toBe('none');
  expect(moveStore.get()).toMatchObject({ sameColor: false, moving: true });
  await settle();
  expect(moveStore.get().moving).toBe(false);
});

it('goes back with the screen left on top, and drops it at the end', async () => {
  await renderRouter(layout, { initialUrl: '/' });
  await go(() => router.push('/safar'));
  await settle();
  await go(() => router.back());
  expect(drawn()).toEqual(['home', 'safar']);
  expect(taps('home')).toBe('auto');
  expect(taps('safar')).toBe('none');
  await settle();
  expect(drawn()).toEqual(['home']);
});

it('moves back to home from a cold link, which has no home to pop to', async () => {
  await renderRouter(layout, { initialUrl: '/safar' });
  await go(() => router.dismissTo('/'));
  // As a move back: the screen left stays on top while it goes.
  expect(drawn()).toEqual(['home', 'safar']);
  expect(taps('home')).toBe('auto');
  await settle();
  expect(drawn()).toEqual(['home']);
});

it('goes home once for a double tap, with one home', async () => {
  await renderRouter(layout, { initialUrl: '/' });
  await go(() => router.push('/safar'));
  await settle();
  await go(() => router.dismissTo('/'));
  await go(() => router.dismissTo('/'));
  await settle();
  expect(count('home')).toBe(1);
  expect(count('safar')).toBe(0);
  expect(screen).toHavePathname('/');
});

describe('arriving at a run, which shows a placeholder while it loads', () => {
  const themed = { ...DEFAULT_TRANSITION, slidePx: 24 };
  const runs = { _layout: RootLayout, index: layout.index, 'play/[theme]': ClassicRoute, 'play/adventure': AdventureRoute };

  async function enter(path: '/play/safar' | '/play/adventure') {
    await renderRouter(runs, { initialUrl: '/' });
    await go(() => router.push(path));
    await waitFor(() => expect(screen.getByTestId('game-screen')).toBeTruthy());
  }

  afterEach(() => {
    for (const theme of Object.values(THEMES)) delete theme.transition;
  });

  it.each(['/play/safar', '/play/adventure'] as const)("keeps the theme's own transition at %s", async (path) => {
    for (const theme of Object.values(THEMES)) theme.transition = themed;
    await enter(path);
    expect(moveStore.get().transition).toBe(themed);
  });

  it('does not take Adventure, its theme not known yet, to match the home it came from', async () => {
    await enter('/play/adventure');
    expect(moveStore.get().sameColor).toBe(false);
  });
});
