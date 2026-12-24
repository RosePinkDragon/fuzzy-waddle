/**
 * #113: the run screen over a saved run that is slow to read: the plain background, then the loading state,
 * then the run. The slot is stood in for, so each step is set by hand.
 */
import { act, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { LevelMode } from '@/copy/strings';
import type { RunScope } from '@/game/types';
import { THEMES } from '@/themes/themes';

import { RunScreen } from '../RunScreen';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
const mockRedirect = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ dismissTo: jest.fn(), canGoBack: () => true }),
  Redirect: ({ href }: { href: string }) => {
    mockRedirect(href);
    return null;
  },
}));
let mockGame: Record<string, unknown>;
jest.mock('@/hooks/useRun', () => ({ useRun: () => mockGame }));
jest.mock('@/hooks/useChallengeShare', () => ({ useChallengeShare: () => ({ share: jest.fn(), prompt: null }) }));
jest.mock('@/game/run', () => ({ livesLeft: () => 7 }));
jest.mock('@/game/runSnapshot', () => ({ ladderOf: () => ({ reached: () => null }) }));
jest.mock('@/screens/GameView', () => {
  const { View } = jest.requireActual('react-native');
  return { GameView: ({ theme }: { theme: { id: string } }) => <View testID="game-screen" accessibilityLabel={theme.id} /> };
});
jest.mock('@/screens/MilestoneView', () => ({ MilestoneView: () => null }));
jest.mock('@/screens/FlopView', () => ({ FlopView: () => null }));

jest.setTimeout(30000);
beforeEach(() => {
  jest.useFakeTimers();
  mockRedirect.mockClear();
  mockGame = { phase: 'loading', run: null, doc: null };
});
afterEach(() => jest.useRealTimers());

const loaded = (category: string) => ({
  phase: 'ready',
  run: { status: 'playing', hits: 0, current: { word: { category } } },
  doc: { rules: {} },
});
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
const bgOf = () => StyleSheet.flatten((screen.getByTestId('run-loading') as unknown as { children: { props: { style: never } }[] }).children[0].props.style) as { backgroundColor?: string };

async function open(scope: RunScope = 'safar', mode: LevelMode = 'classic') {
  const view = await render(<RunScreen scope={scope} mode={mode} />);
  return (game: Record<string, unknown>) => {
    mockGame = game;
    return view.rerender(<RunScreen scope={scope} mode={mode} />);
  };
}

it('goes from the plain background to the loading state, and on to the game once that has stayed', async () => {
  const become = await open();
  await wait(299);
  expect(screen.getByTestId('run-loading')).toBeTruthy();
  expect(screen.queryByTestId('loading-state')).toBeNull();
  await wait(1);
  expect(screen.getByTestId('loading-state')).toBeTruthy();
  await become(loaded('safar'));
  await wait(299);
  expect(screen.getByTestId('loading-state')).toBeTruthy();
  expect(screen.queryByTestId('game-screen')).toBeNull();
  await wait(1);
  expect(screen.getByTestId('game-screen')).toBeTruthy();
  // The loading state is moved from, as any view is: hidden while it goes, then gone.
  expect(screen.getByTestId('view-leaving', { includeHiddenElements: true })).toBeTruthy();
  await wait(1000);
  expect(screen.queryByTestId('loading-state', { includeHiddenElements: true })).toBeNull();
});

it('shows no loading state for a fast load, then or later', async () => {
  const become = await open();
  await wait(250);
  await become(loaded('safar'));
  expect(screen.getByTestId('game-screen')).toBeTruthy();
  await wait(1000);
  expect(screen.queryByTestId('loading-state', { includeHiddenElements: true })).toBeNull();
});

it('keeps Adventure in one set of colours while the loading state shows, even once its word is known', async () => {
  const become = await open('adventure', 'adventure');
  await wait(300);
  await become(loaded('khana'));
  expect(bgOf().backgroundColor).toBe(THEMES.filmy.colors.bg);
  await wait(300);
  expect(screen.getByTestId('game-screen').props.accessibilityLabel).toBe('khana');
});

it('shows the recovery sheet after a slow load, once the loading state has stayed', async () => {
  const become = await open();
  await wait(300);
  await become({ phase: 'recoveryPending', run: null, doc: null, recovery: null });
  expect(screen.queryByTestId('recovery-sheet')).toBeNull();
  await wait(300);
  expect(screen.getByTestId('recovery-sheet')).toBeTruthy();
});

it('goes home at once from an empty slot, without waiting out the loading state', async () => {
  const become = await open();
  await wait(300);
  await become({ phase: 'empty', run: null, doc: null });
  expect(mockRedirect).toHaveBeenCalledWith('/');
});
