/**
 * #258: the run and challenge screens move between their views, and the two places where a double tap must not
 * reach the board it brought up. The real routes and views run over a real store on an in-memory storage, with
 * the two-word test ladder. The tap guard's edge is set on the fake timers' clock.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';

import ChallengeRoute from '@/app/c/[wordId]';
import Home from '@/app/index';
import AdventureRoute from '@/app/play/adventure';
import ClassicRoute from '@/app/play/[theme]';
import { ALL_WORDS } from '@/data/words';
import { ALPHABET, lettersOf } from '@/game/answer';
import { flopDelayMs } from '@/game/config';
import { mixedBank, scopedContent, TWO_CATEGORY_WORDS } from '@/game/__tests__/helpers';
import { seededRng } from '@/game/rng';
import type { RunMode, RunScope, Word } from '@/game/types';
import * as device from '@/lib/device';
import * as controller from '@/lib/runController';
import { createRunStore, type RawStorage, type RunStore } from '@/lib/runStore';
import type { RawRead } from '@/lib/storage';
import { MOTION } from '@/themes/motion';

process.env.EXPO_PUBLIC_TEST_LADDER = '1';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
const mockRouter = { push: jest.fn(), replace: jest.fn(), setParams: jest.fn(), dismissTo: jest.fn(), canGoBack: () => true };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
  Redirect: () => null,
}));
let mockInner: RunStore;
jest.mock('@/lib/runStore', () => {
  const actual = jest.requireActual('@/lib/runStore');
  return {
    ...actual,
    runStore: {
      inspect: (...a: unknown[]) => (mockInner.inspect as (...x: unknown[]) => unknown)(...a),
      open: (...a: unknown[]) => (mockInner.open as (...x: unknown[]) => unknown)(...a),
      act: (...a: unknown[]) => (mockInner.act as (...x: unknown[]) => unknown)(...a),
    },
  };
});

jest.setTimeout(40000);

class FakeStorage implements RawStorage {
  data = new Map<string, string>();
  async read(key: string): Promise<RawRead> {
    return { ok: true, raw: this.data.get(key) ?? null };
  }
  async write(key: string, raw: string): Promise<boolean> {
    this.data.set(key, raw);
    return true;
  }
}

let actions: string[];
/** Set to hold every save back until it resolves. */
let held: Promise<void> | undefined;
function useStore(words: Word[]) {
  const inner = createRunStore({ storage: new FakeStorage(), rng: seededRng(3), content: scopedContent(words), newRunId: () => 'run-1' });
  mockInner = {
    inspect: (s, m) => inner.inspect(s, m),
    open: (s, m) => inner.open(s, m),
    act: async (s, m, seen, action) => {
      actions.push(action.type);
      await held;
      return inner.act(s, m, seen, action);
    },
  };
}
async function stored(scope: RunScope = 'safar', mode: RunMode = 'classic') {
  const view = await mockInner.inspect(scope, mode);
  if (view.kind !== 'resumable' && view.kind !== 'terminal') throw new Error(`no saved run: ${view.kind}`);
  return view.doc;
}

/** Each test starts well after the last one, so none begins inside its guard. */
let start = 1_000_000;
const hidden = { includeHiddenElements: true };
const leaving = () => screen.queryByTestId('view-leaving', hidden);
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
/** A tap, and the save behind it. */
async function press(testID: string) {
  await fireEvent.press(screen.getByTestId(testID));
  await wait(0);
}
/** Past the end of a move. */
const settle = () => wait(500);
async function solve(scope: RunScope = 'safar', mode: RunMode = 'classic') {
  for (const l of lettersOf((await stored(scope, mode)).run.current!.word.answer)) await press(`key-${l}`);
}
type Layer = { children: unknown[]; props: { style: never } };
/** A screen's content opacity as drawn, or 0 once it is gone. */
function opacityOf(testID: string): number {
  const found = screen.queryByTestId(testID, hidden) as unknown as Layer | null;
  return found ? (StyleSheet.flatten((found.children[1] as Layer).props.style) as { opacity: number }).opacity : 0;
}
/** Frame by frame through a move into a loss: the two pictures are never on screen together. */
async function expectNoDouble(from: string, to: string) {
  let together = 0;
  let halfway = false;
  for (let t = 0; t < 400; t += 16) {
    const [old, next] = [opacityOf(from), opacityOf(to)];
    if (old > 0 && next > 0) together += 1;
    halfway ||= next > 0.1 && next < 0.9;
    await wait(16);
  }
  expect(together).toBe(0);
  expect(halfway).toBe(true);
}
const wrongLetter = async (scope: RunScope = 'safar', mode: RunMode = 'classic') => {
  const answer = lettersOf((await stored(scope, mode)).run.current!.word.answer);
  return ALPHABET.find((l) => !answer.has(l))!;
};
async function open() {
  mockParams = { theme: 'safar' };
  await render(<ClassicRoute />);
  await waitFor(() => expect(screen.getByTestId('game-screen')).toBeTruthy());
}
/** Two solved words: the test ladder's first boss round. */
async function toMilestone() {
  await open();
  await solve();
  await wait(5000);
  await solve();
  await waitFor(() => expect(screen.getByTestId('milestone-screen')).toBeTruthy());
}

const os = Platform.OS;
const listeners = new Set<unknown>();
// The test environment's window has neither, so what is put back must still take the unmount.
const real = { add: window.addEventListener ?? (() => {}), remove: window.removeEventListener ?? (() => {}) };
function onWeb() {
  Platform.OS = 'web';
  jest.spyOn(device, 'subscribeLifecycle').mockReturnValue(() => {});
  listeners.clear();
  window.addEventListener = ((type: string, fn: unknown) => type === 'keydown' && listeners.add(fn)) as never;
  window.removeEventListener = ((type: string, fn: unknown) => type === 'keydown' && listeners.delete(fn)) as never;
}

beforeEach(() => {
  jest.useFakeTimers({ now: (start += 600_000) });
  controller.resetRecoveryRegistry();
  jest.clearAllMocks();
  mockParams = {};
  actions = [];
  held = undefined;
  useStore(mixedBank(['safar']));
});
afterEach(() => {
  Platform.OS = os;
  Object.assign(window, { addEventListener: real.add, removeEventListener: real.remove });
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('the views of a run', () => {
  it('opens a saved run in place, with nothing to move from', async () => {
    await open();
    expect(leaving()).toBeNull();
  });

  it('moves from the game to the milestone and back, the view left behind until the move ends', async () => {
    await toMilestone();
    expect(screen.getByTestId('game-screen', hidden)).toBeTruthy();
    expect(screen.queryByTestId('game-screen')).toBeNull();
    await settle();
    expect(screen.queryByTestId('game-screen', hidden)).toBeNull();

    await press('keep-playing');
    await waitFor(() => expect(screen.getByTestId('game-screen')).toBeTruthy());
    expect(screen.getByTestId('milestone-screen', hidden)).toBeTruthy();
    await settle();
    expect(screen.queryByTestId('milestone-screen', hidden)).toBeNull();
  });

  it('moves into the flop, which never shows beside the picture the fail beat ended on', async () => {
    onWeb();
    await open();
    const answer = lettersOf((await stored()).run.current!.word.answer);
    for (const l of ALPHABET.filter((x) => !answer.has(x)).slice(0, 7)) await press(`key-${l}`);
    expect((await stored()).run.status).toBe('over');
    await wait(flopDelayMs('safar'));
    expect(screen.getByTestId('flop-screen')).toBeTruthy();
    await expectNoDouble('game-screen', 'flop-screen');
    expect(screen.queryByTestId('game-screen', hidden)).toBeNull();
  });
});

describe('after "Play Level N"', () => {
  it(`ignores letter keys for ${MOTION.tapGuardMs}ms, then takes them`, async () => {
    await toMilestone();
    const tapped = Date.now();
    await press('keep-playing');
    await waitFor(() => expect(screen.getByTestId('game-screen')).toBeTruthy());
    const before = (await stored()).revision;
    const letter = await wrongLetter();

    jest.setSystemTime(tapped + MOTION.tapGuardMs - 1);
    await press(`key-${letter}`);
    expect((await stored()).revision).toBe(before);

    jest.setSystemTime(tapped + MOTION.tapGuardMs);
    await press(`key-${letter}`);
    expect((await stored()).run.current!.wrong).toEqual([letter]);
  });

  it('leaves the power-ups live', async () => {
    await toMilestone();
    await press('keep-playing');
    await waitFor(() => expect(screen.getByTestId('game-screen')).toBeTruthy());
    await press('powerup-1');
    expect((await stored()).run.current!.cluesRevealed).toBe(1);
  });

  it('draws one next word for a double tap', async () => {
    await toMilestone();
    actions = [];
    // The second tap comes before the save behind the first has finished.
    let save = () => {};
    held = new Promise((resolve) => (save = resolve));
    await press('keep-playing');
    await press('keep-playing');
    await act(async () => save());
    await waitFor(() => expect(screen.getByTestId('game-screen')).toBeTruthy());
    expect(actions).toEqual(['continue']);
  });
});

describe('after the Adventure card', () => {
  async function fromHome(card: 'category-adventure' | 'category-safar') {
    const home = await render(<Home />);
    await waitFor(() => expect(screen.getByTestId(card)).toBeTruthy());
    const tapped = Date.now();
    await press(card);
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalled());
    await home.unmount();
    mockParams = { theme: 'safar' };
    await render(card === 'category-adventure' ? <AdventureRoute /> : <ClassicRoute />);
    await waitFor(() => expect(screen.getByTestId('game-screen')).toBeTruthy());
    return tapped;
  }

  it('does not let the second tap of a double tap spend a power-up, and takes it after the guard', async () => {
    const tapped = await fromHome('category-adventure');
    const doc = () => stored('adventure', 'adventure');
    const before = (await doc()).run.powerUps;

    jest.setSystemTime(tapped + MOTION.tapGuardMs - 1);
    await press('powerup-1');
    expect((await doc()).run.powerUps).toEqual(before);
    expect((await doc()).run.current!.cluesRevealed).toBe(0);

    jest.setSystemTime(tapped + MOTION.tapGuardMs);
    await press('powerup-1');
    expect((await doc()).run.current!.cluesRevealed).toBe(1);
  });

  it('leaves the letter keys live', async () => {
    await fromHome('category-adventure');
    const letter = await wrongLetter('adventure', 'adventure');
    await press(`key-${letter}`);
    expect((await stored('adventure', 'adventure')).run.current!.wrong).toEqual([letter]);
  });

  it('guards nothing after a Classic card', async () => {
    await fromHome('category-safar');
    await press('powerup-1');
    expect((await stored()).run.current!.cluesRevealed).toBe(1);
  });
});

describe('an Adventure run', () => {
  beforeEach(onWeb);

  it.each([
    ['moves into the next theme when the category changes, and the board left stops listening', TWO_CATEGORY_WORDS, true],
    ['does not move to a next word of the same category', mixedBank(['filmy']), false],
  ] as const)('%s', async (_, words, changes) => {
    useStore([...words]);
    await render(<AdventureRoute />);
    await waitFor(() => expect(screen.getByTestId('game-screen')).toBeTruthy());

    let checked = 0;
    for (let n = 0; n < 6 && checked < 2; n += 1) {
      const word = (await stored('adventure', 'adventure')).run.current!.word;
      await solve('adventure', 'adventure');
      // Just past the longest solved pause, and inside the move that follows it.
      let next = word;
      // A move out of the milestone is the other test's: only game to game is checked.
      let viaMilestone = false;
      for (let t = 0; t < 100 && next.id === word.id; t += 1) {
        await wait(50);
        if (screen.queryByTestId('milestone-screen')) {
          await settle();
          await press('keep-playing');
          viaMilestone = true;
        }
        next = (await stored('adventure', 'adventure')).run.current!.word;
      }
      expect(next.id).not.toBe(word.id);
      await waitFor(() => expect(screen.getByTestId('game-screen')).toBeTruthy(), { interval: 10 });
      if (!viaMilestone) {
        const changed = next.category !== word.category;
        expect(leaving() !== null).toBe(changed);
        expect(listeners.size).toBe(1);
        if (changed === changes) checked += 1;
        else expect(changed).toBe(false);
      }
      await settle();
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe('a challenge', () => {
  const word = ALL_WORDS.find((w) => w.category === 'filmy' && w.difficulty === 'easy')!;

  it('moves from its landing to the game and on to the result', async () => {
    mockParams = { wordId: word.id };
    await render(<ChallengeRoute />);
    expect(leaving()).toBeNull();
    await press('accept-challenge');
    expect(screen.getByTestId('game-screen')).toBeTruthy();
    expect(screen.getByTestId('challenge-landing', hidden)).toBeTruthy();
    await settle();
    expect(screen.queryByTestId('challenge-landing', hidden)).toBeNull();

    for (const l of lettersOf(word.answer)) await press(`key-${l}`);
    expect(screen.getByTestId('challenge-result')).toBeTruthy();
    expect(screen.getByTestId('game-screen', hidden)).toBeTruthy();
    await settle();
    expect(screen.queryByTestId('game-screen', hidden)).toBeNull();
  });

  it('never shows a lost result beside the picture the fail beat ended on', async () => {
    onWeb();
    mockParams = { wordId: word.id };
    await render(<ChallengeRoute />);
    await press('accept-challenge');
    await settle();
    // An easy word has 9 lives.
    for (const l of ALPHABET.filter((x) => !lettersOf(word.answer).has(x)).slice(0, 9)) await press(`key-${l}`);
    await wait(flopDelayMs('filmy'));
    await expectNoDouble('game-screen', 'challenge-result');
  });
});
