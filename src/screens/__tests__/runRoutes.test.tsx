/**
 * The run routes (#168, #169): `/play/adventure` and `/play/<theme>` render one `RunScreen` over a slot.
 * These tests mount the real route components over a real run store on an in-memory storage.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';
import { BackHandler, StyleSheet } from 'react-native';

import AdventureRoute from '@/app/play/adventure';
import ClassicRoute from '@/app/play/[theme]';
import { recovery, ui } from '@/copy/strings';
import { ALPHABET, lettersOf } from '@/game/answer';
import { mixedBank, scopedContent, TWO_CATEGORY_WORDS } from '@/game/__tests__/helpers';
import { seededRng } from '@/game/rng';
import type { RunMode, RunScope } from '@/game/types';
import * as controller from '@/lib/runController';
import { createRunStore, type RawStorage, type RunStore } from '@/lib/runStore';
import { keys, type RawRead } from '@/lib/storage';
import { THEMES } from '@/themes/themes';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
let mockCanGoBack = true;
const mockRouter = { push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), canGoBack: () => mockCanGoBack };
const mockRedirects: string[] = [];
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  Redirect: ({ href }: { href: string }) => {
    mockRedirects.push(href);
    return null;
  },
}));
// The route's controller talks to `runStore`; the tests swap what is behind it.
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

let storage: FakeStorage;
let actions: string[];

function useStore(words = mixedBank()) {
  const inner = createRunStore({
    storage,
    rng: seededRng(3),
    content: scopedContent(words),
    newRunId: (() => {
      let n = 0;
      return () => `run-${(n += 1)}`;
    })(),
  });
  mockInner = {
    inspect: (s, m) => inner.inspect(s, m),
    open: (s, m) => inner.open(s, m),
    act: async (s, m, seen, action) => {
      actions.push(action.type);
      return inner.act(s, m, seen, action);
    },
  };
}

async function stored(scope: RunScope, mode: RunMode) {
  const view = await mockInner.inspect(scope, mode);
  if (view.kind !== 'resumable') throw new Error(`no saved run: ${view.kind}`);
  return view.doc;
}

const bgOf = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never)?.backgroundColor;
type Element = ReturnType<typeof screen.getByTestId>;
/** The Modal around a sheet's content: the element that owns Android back (`onRequestClose`). */
function modalOf(el: Element): Element {
  let node: Element | null = el;
  while (node && typeof node.props.onRequestClose !== 'function') node = node.parent;
  if (!node) throw new Error('no Modal around the sheet');
  return node;
}
const press = (letter: string) => fireEvent.press(screen.getByTestId(`key-${letter}`));
async function solve(scope: RunScope, mode: RunMode) {
  for (const l of lettersOf((await stored(scope, mode)).run.current!.word.answer)) await press(l);
}

beforeEach(() => {
  controller.resetRecoveryRegistry();
  jest.clearAllMocks();
  mockRedirects.length = 0;
  mockParams = {};
  mockCanGoBack = true;
  storage = new FakeStorage();
  actions = [];
  useStore();
});
afterEach(() => jest.restoreAllMocks());

describe('/play/adventure', () => {
  it('plays a run, and the theme follows each word without remounting the controller', async () => {
    useStore(TWO_CATEGORY_WORDS);
    const made = jest.spyOn(controller, 'createRunController');
    await render(<AdventureRoute />);
    await waitFor(() => expect(screen.getByTestId('game-screen')).toBeTruthy());

    const seen = new Set<string>();
    for (let level = 1; level <= 3; level += 1) {
      const word = (await stored('adventure', 'adventure')).run.current!.word;
      seen.add(word.category);
      expect(screen.getByText(`ADVENTURE · ${THEMES[word.category].copy.label}`)).toBeTruthy();
      expect(screen.getByText(`Level ${level}`)).toBeTruthy();
      // Only the theme paints this: the screen wears the word's category, not Filmy or a fixed theme.
      // The screen's background layer: the content over it moves on its own (#258).
      expect(bgOf(screen.getByTestId('game-screen').children[0] as Element)).toBe(THEMES[word.category].colors.bg);
      await solve('adventure', 'adventure');
      await waitFor(
        async () => expect((await stored('adventure', 'adventure')).run.current!.word.id).not.toBe(word.id),
        { timeout: 4000 },
      );
    }
    expect(seen.size).toBe(2);
    expect(made).toHaveBeenCalledTimes(1);
    expect(mockRedirects).toEqual([]);
  });
});

describe('/play/<theme>', () => {
  it('plays the Classic run for that category', async () => {
    mockParams = { theme: 'khana' };
    await render(<ClassicRoute />);
    await waitFor(() => expect(screen.getByTestId('game-screen')).toBeTruthy());
    expect(screen.getByText(THEMES.khana.copy.label)).toBeTruthy();
    expect(screen.getByText('Level 1')).toBeTruthy();
    expect((await stored('khana', 'classic')).run.current!.word.category).toBe('khana');
  });

  it('goes home for a theme that does not exist', async () => {
    mockParams = { theme: 'adventure' };
    await render(<ClassicRoute />);
    expect(mockRedirects).toEqual(['/']);
  });
});

describe('leaving a run', () => {
  it('back goes to home by popping to it, so there is never a second home (#257)', async () => {
    mockParams = { theme: 'safar' };
    await render(<ClassicRoute />);
    await waitFor(() => expect(screen.getByTestId('game-screen')).toBeTruthy());
    fireEvent.press(screen.getByTestId('header-back'));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('on the flop the third link reads "Go to home" and goes home', async () => {
    mockParams = { theme: 'safar' };
    await render(<ClassicRoute />);
    await waitFor(() => expect(screen.getByTestId('game-screen')).toBeTruthy());
    const answer = (await stored('safar', 'classic')).run.current!.word.answer;
    // Classic runs on 7 lives: this many wrong letters end the run.
    const wrong = ALPHABET.filter((l) => !lettersOf(answer).has(l)).slice(0, 7);
    for (const l of wrong) await press(l);
    await waitFor(() => expect(screen.getByTestId('flop-screen')).toBeTruthy(), { timeout: 4000 });
    expect(screen.getByText(ui.goHome)).toBeTruthy();
    fireEvent.press(screen.getByTestId('go-home'));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
  });

  describe('Android back', () => {
    /** The listeners the screen registered, so a test can press the hardware back button. */
    function captureBack() {
      const handlers: (() => boolean | null | undefined)[] = [];
      type Handler = Parameters<typeof BackHandler.addEventListener>[1];
      const add = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler: Handler) => {
        const own = () => handler(undefined as never);
        handlers.push(own);
        return { remove: () => void handlers.splice(handlers.indexOf(own), 1) };
      });
      const press = () => [...handlers].reverse().some((h) => h());
      return { handlers, press, add };
    }

    it.each([
      ['Classic', ClassicRoute, { theme: 'safar' }, 'game-screen'],
      ['Adventure', AdventureRoute, {}, 'game-screen'],
    ] as const)('on a %s run opened by a cold link (nothing behind it) goes to home instead of exiting', async (_name, Route, params, testID) => {
      const back = captureBack();
      mockCanGoBack = false;
      mockParams = { ...params };
      await render(<Route />);
      await waitFor(() => expect(screen.getByTestId(testID)).toBeTruthy());
      expect(back.press()).toBe(true);
      expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
    });

    it('with history behind the run leaves back to the stack', async () => {
      const back = captureBack();
      mockCanGoBack = true;
      mockParams = { theme: 'safar' };
      await render(<ClassicRoute />);
      await waitFor(() => expect(screen.getByTestId('game-screen')).toBeTruthy());
      expect(back.press()).toBe(false);
      expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    });

    it('stops listening when the run screen goes away', async () => {
      const back = captureBack();
      mockParams = { theme: 'safar' };
      const view = await render(<ClassicRoute />);
      await waitFor(() => expect(screen.getByTestId('game-screen')).toBeTruthy());
      expect(back.handlers.length).toBe(1);
      await view.unmount();
      expect(back.handlers.length).toBe(0);
    });
  });
});

describe('bad data and an empty pool', () => {
  it('shows the recovery sheet once, then plays the recovered run with no redirect', async () => {
    storage.data.set(keys.run('cricket', 'classic'), '{"schema":999}');
    mockParams = { theme: 'cricket' };
    const first = await render(<ClassicRoute />);
    await waitFor(() => expect(screen.getByTestId('recovery-sheet')).toBeTruthy());
    expect(screen.getByText(recovery.title('classic'))).toBeTruthy();
    expect(screen.queryByTestId('game-screen')).toBeNull();

    await fireEvent.press(screen.getByTestId('recovery-ok'));
    await waitFor(() => expect(screen.getByTestId('game-screen')).toBeTruthy());
    expect(screen.queryByTestId('recovery-sheet')).toBeNull();
    expect(mockRedirects).toEqual([]);
    expect((await stored('cricket', 'classic')).run.hits).toBe(0);

    // Coming back later goes straight to the game: the notice was shown.
    await first.unmount();
    await render(<ClassicRoute />);
    await waitFor(() => expect(screen.getByTestId('game-screen')).toBeTruthy());
    expect(screen.queryByTestId('recovery-sheet')).toBeNull();
    expect(mockRedirects).toEqual([]);
  });

  it('Android back on the recovery sheet acknowledges it like the button', async () => {
    storage.data.set(keys.run('cricket', 'classic'), '{"schema":999}');
    mockParams = { theme: 'cricket' };
    await render(<ClassicRoute />);
    await waitFor(() => expect(screen.getByTestId('recovery-sheet')).toBeTruthy());
    await fireEvent(modalOf(screen.getByTestId('recovery-sheet')), 'requestClose');
    await waitFor(() => expect(screen.getByTestId('game-screen')).toBeTruthy());
    expect(screen.queryByTestId('recovery-sheet')).toBeNull();
    expect(mockRedirects).toEqual([]);
  });

  it('says the bests stay when one survived, and leaves that line out when none did', async () => {
    storage.data.set(keys.run('khana', 'classic'), '{"schema":999,"best":{"hits":12,"club":null}}');
    mockParams = { theme: 'khana' };
    await render(<ClassicRoute />);
    await waitFor(() => expect(screen.getByText(recovery.body(true))).toBeTruthy());
    expect(screen.getByText(/Your bests stay as they were\./)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('recovery-ok'));
    await waitFor(() => expect(screen.getByTestId('game-screen')).toBeTruthy());

    storage.data.set(keys.run('safar', 'classic'), '{"schema":999}');
    mockParams = { theme: 'safar' };
    await render(<ClassicRoute />);
    await waitFor(() => expect(screen.getByText(recovery.body(false))).toBeTruthy());
    expect(screen.queryByText(/bests stay/)).toBeNull();
  });

  it('shows the same sheet for Adventure', async () => {
    storage.data.set(keys.run('adventure', 'adventure'), 'not json');
    await render(<AdventureRoute />);
    await waitFor(() => expect(screen.getByText(recovery.title('adventure'))).toBeTruthy());
    await fireEvent.press(screen.getByTestId('recovery-ok'));
    await waitFor(() => expect(screen.getByTestId('game-screen')).toBeTruthy());
    expect(mockRedirects).toEqual([]);
  });

  it('goes home when the pool has no word to play', async () => {
    useStore([]);
    await render(<AdventureRoute />);
    await waitFor(() => expect(mockRedirects).toEqual(['/']));
  });
});

describe('a link cannot start a new run', () => {
  it('opens the saved run unchanged even with a fresh flag in the URL', async () => {
    mockParams = { theme: 'tyohar' };
    const first = await render(<ClassicRoute />);
    await waitFor(() => expect(screen.getByTestId('game-screen')).toBeTruthy());
    const answer = (await stored('tyohar', 'classic')).run.current!.word.answer;
    await press(ALPHABET.find((l) => !lettersOf(answer).has(l))!);
    const before = await stored('tyohar', 'classic');
    await first.unmount();
    actions.length = 0;

    mockParams = { theme: 'tyohar', fresh: '1', new: '1', run: 'new' };
    await render(<ClassicRoute />);
    await waitFor(() => expect(screen.getByTestId('game-screen')).toBeTruthy());
    expect((await stored('tyohar', 'classic')).runId).toBe(before.runId);
    expect(actions).not.toContain('newRun');
  });

  it('no route or the run screen imports startNewRun', () => {
    const src = path.resolve(__dirname, '../..');
    for (const file of ['app/play/adventure.tsx', 'app/play/[theme].tsx', 'screens/RunScreen.tsx']) {
      expect(fs.readFileSync(path.join(src, file), 'utf8')).not.toMatch(/import\s*\{[^}]*\b(startNewRun|startFresh|enterSlot)\b/);
    }
  });
});
