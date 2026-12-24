/**
 * The mode-select home (#170): card states, the Resume / Start fresh prompt, one action per tap, `?play=`
 * and the saving-off notice. The real home runs over a real run store on an in-memory storage.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import Home from '@/app/index';
import { a11y, adventure, home, unsaved } from '@/copy/strings';
import { ALPHABET, lettersOf } from '@/game/answer';
import { mixedBank, scopedContent } from '@/game/__tests__/helpers';
import { RUN_LIVES_MARKS } from '@/game/config';
import { seededRng } from '@/game/rng';
import * as device from '@/lib/device';
import type { RunMode, RunScope } from '@/game/types';
import { createRunStore, type RawStorage, type RunStore } from '@/lib/runStore';
import { keys, type RawRead } from '@/lib/storage';
import { MOTION } from '@/themes/motion';
import { THEME_ORDER, THEMES } from '@/themes/themes';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
const mockRouter = { push: jest.fn(), replace: jest.fn(), setParams: jest.fn() };
let mockParams: Record<string, string | string[]> = {};
/** The focus effects the home registered, so a test can focus the screen again (coming back from a run). */
const mockFocus = new Set<() => void | (() => void)>();
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    useRouter: () => mockRouter,
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (effect: () => void | (() => void)) =>
      useEffect(() => {
        mockFocus.add(effect);
        const cleanup = effect();
        return () => {
          mockFocus.delete(effect);
          cleanup?.();
        };
      }, [effect]),
  };
});
// The home talks to `runStore`; the tests swap what is behind it.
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
  failWrites = false;
  unreadable = new Set<string>();
  async read(key: string): Promise<RawRead> {
    return this.unreadable.has(key) ? { ok: false } : { ok: true, raw: this.data.get(key) ?? null };
  }
  async write(key: string, raw: string): Promise<boolean> {
    if (this.failWrites) return false;
    this.data.set(key, raw);
    return true;
  }
}

let storage: FakeStorage;
/** Every action the home (and the seeding below) sent to the store, as `scope:mode:type`. */
let actions: string[];
/** Set to hold the next `newRun` until the test releases it. */
let gate: Promise<void> | null;

function useStore(unsavedStorage = storage) {
  const inner = createRunStore({
    storage: unsavedStorage,
    rng: seededRng(3),
    content: scopedContent(mixedBank()),
    newRunId: (() => {
      let n = 0;
      return () => `run-${(n += 1)}`;
    })(),
  });
  mockInner = {
    inspect: (s, m) => inner.inspect(s, m),
    open: (s, m) => inner.open(s, m),
    act: async (s, m, seen, action) => {
      actions.push(`${s}:${m}:${action.type}`);
      if (action.type === 'newRun' && gate) await gate;
      return inner.act(s, m, seen, action);
    },
  };
}

async function docOf(scope: RunScope, mode: RunMode) {
  const out = await mockInner.open(scope, mode);
  if (out.kind === 'empty') throw new Error('empty');
  return out.doc;
}

/** Plays a slot to `hits` hits and `lost` lives lost, leaving the run saved. */
async function seed(scope: RunScope, mode: RunMode, { hits = 0, lost = 0 }: { hits?: number; lost?: number } = {}) {
  let doc = await docOf(scope, mode);
  const send = async (action: Parameters<RunStore['act']>[3]) => {
    const r = await mockInner.act(scope, mode, doc, action);
    if (r.kind !== 'saved' && r.kind !== 'unsaved') throw new Error(`act ${r.kind}`);
    doc = r.doc;
  };
  for (let i = 0; i < hits; i += 1) {
    for (const letter of lettersOf(doc.run.current!.word.answer)) await send({ type: 'guess', letter });
    await send({ type: 'continue' });
  }
  const wrong = ALPHABET.filter((l) => !lettersOf(doc.run.current!.word.answer).has(l)).slice(0, lost);
  for (const letter of wrong) await send({ type: 'guess', letter });
  return doc;
}

/** Ends the run on a slot, so its card is a finished run. */
async function finish(scope: RunScope, mode: RunMode) {
  const doc = await docOf(scope, mode);
  await mockInner.act(scope, mode, doc, { type: 'abandon' });
  return doc;
}

const tapCard = (id: string) => fireEvent.press(screen.getByTestId(`category-${id}`));
const newRuns = () => actions.filter((a) => a.endsWith(':newRun'));
/** A tap on "Start fresh" once the sheet's guard is over (#262). */
async function pressStartFresh(times = 1) {
  const button = await screen.findByTestId('start-fresh');
  const clock = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + MOTION.tapGuardMs);
  for (let i = 0; i < times; i += 1) await fireEvent.press(button);
  clock.mockRestore();
}
type Element = ReturnType<typeof screen.getByTestId>;
/** The Modal around the sheet: the element that owns Android back (`onRequestClose`). */
function modalOf(el: Element): Element {
  let node: Element | null = el;
  while (node && typeof node.props.onRequestClose !== 'function') node = node.parent;
  if (!node) throw new Error('no Modal around the sheet');
  return node;
}

afterEach(() => jest.restoreAllMocks());

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockFocus.clear();
  storage = new FakeStorage();
  actions = [];
  gate = null;
  useStore();
});

describe('the cards', () => {
  it('shows five Classic cards and Adventure with "Not played yet" on a first visit', async () => {
    await render(<Home />);
    await screen.findByTestId('category-adventure');
    expect(screen.getByText(home.classicHeading)).toBeTruthy();
    expect(screen.getByText(home.adventureHeading)).toBeTruthy();
    expect(screen.getByText(home.tagline)).toBeTruthy();
    expect(screen.getByText(home.footnote(RUN_LIVES_MARKS))).toBeTruthy();
    for (const id of THEME_ORDER) {
      const card = screen.getByTestId(`category-${id}`);
      expect(within(card).getByText(THEMES[id].copy.name)).toBeTruthy();
      expect(within(card).getByText(home.noBest)).toBeTruthy();
      expect(card.props.accessibilityLabel).toBe(`${THEMES[id].copy.name}: ${a11y.homeNotPlayed}`);
      expect(card.props.accessibilityRole).toBe('button');
    }
    const adv = screen.getByTestId('category-adventure');
    expect(within(adv).getByText(adventure.chipNew)).toBeTruthy();
    expect(within(adv).getByText(home.noBest)).toBeTruthy();
    expect(adv.props.accessibilityLabel).toBe(`Adventure: ${a11y.homeNotPlayed}`);
    expect(screen.queryByTestId('saving-off-notice')).toBeNull();
  });

  it('shows a saved Classic run, a best with its club, a best alone, and a saved Adventure run', async () => {
    await seed('filmy', 'classic', { hits: 2, lost: 3 });
    await seed('khana', 'classic', { hits: 3 });
    await finish('khana', 'classic');
    await seed('adventure', 'adventure', { hits: 2, lost: 1 });
    await render(<Home />);
    await screen.findByText(home.runSaved);

    const filmy = screen.getByTestId('category-filmy');
    expect(within(filmy).getByText(home.runSaved)).toBeTruthy();
    expect(within(filmy).getByText(home.classicRun(2, RUN_LIVES_MARKS - 3))).toBeTruthy();
    expect(filmy.props.accessibilityLabel).toBe('Filmy: run saved, 2 hits, 4 lives left');

    const khana = screen.getByTestId('category-khana');
    expect(within(khana).getByText(home.best(3, null))).toBeTruthy();
    expect(khana.props.accessibilityLabel).toBe('Khana: best 3 hits');
    expect(within(screen.getByTestId('category-safar')).getByText(home.noBest)).toBeTruthy();

    const adv = screen.getByTestId('category-adventure');
    expect(within(adv).getByText(adventure.chipSaved)).toBeTruthy();
    expect(within(adv).getByText(adventure.run(3, RUN_LIVES_MARKS - 1))).toBeTruthy();
    expect(adv.props.accessibilityLabel).toBe('Adventure: run saved, Level 3, 6 lives left');
  });

  it('shows a Classic best with its club on the half-width card, and Adventure its best Level', async () => {
    // A stored best document with a club; the card reads it from the slot alone.
    const doc = await docOf('safar', 'classic');
    const stored = JSON.parse(storage.data.get(keys.run('safar', 'classic'))!);
    stored.best = { hits: 23, club: 100 };
    stored.terminal = 'abandoned';
    storage.data.set(keys.run('safar', 'classic'), JSON.stringify(stored));
    const adv = JSON.parse(JSON.stringify(stored));
    await docOf('adventure', 'adventure');
    adv.scope = 'adventure';
    const advDoc = JSON.parse(storage.data.get(keys.run('adventure', 'adventure'))!);
    advDoc.best = { hits: 11, club: null };
    advDoc.terminal = 'abandoned';
    storage.data.set(keys.run('adventure', 'adventure'), JSON.stringify(advDoc));
    expect(doc.runId).toBeTruthy();

    await render(<Home />);
    await screen.findByText(home.best(23, home.club(100)));
    expect(screen.getByTestId('category-safar').props.accessibilityLabel).toBe('Safar: best 23 hits, 100 Cr');
    const card = screen.getByTestId('category-adventure');
    // 11 hits is a run that died on Level 12, which is what the flop and the game header say.
    expect(within(card).getByText(adventure.best(12))).toBeTruthy();
    expect(card.props.accessibilityLabel).toBe('Adventure: best Level 12');
    expect(within(card).queryByText(adventure.chipNew)).toBeNull();
  });

  it('a saved Adventure run with no hits does not say "Not played yet"', async () => {
    await seed('adventure', 'adventure');
    await render(<Home />);
    const card = await screen.findByTestId('category-adventure');
    await waitFor(() => expect(within(card).getByText(adventure.chipSaved)).toBeTruthy());
    expect(within(card).queryByText(home.noBest)).toBeNull();
    expect(within(card).getByText(adventure.run(1, RUN_LIVES_MARKS))).toBeTruthy();
    expect(card.props.accessibilityLabel).toBe('Adventure: run saved, Level 1, 7 lives left');
  });

  it('the Adventure card strip is decorative: hidden from screen readers', async () => {
    await render(<Home />);
    await screen.findByTestId('category-adventure');
    const strip = screen.getByTestId('adventure-strip', { includeHiddenElements: true });
    expect(strip.props.accessibilityElementsHidden).toBe(true);
    expect(strip.props.importantForAccessibility).toBe('no-hide-descendants');
  });

  it('each Classic card shows its own best; old difficulty slots are neither read, opened nor changed', async () => {
    const hard = await seed('khana', 'hard', { hits: 2 });
    await finish('khana', 'hard');
    storage.data.set(keys.best('khana', 'easy'), JSON.stringify({ hits: 9, club: 50 }));
    expect(hard.runId).toBeTruthy();
    const before = new Map(storage.data);

    await render(<Home />);
    await screen.findByTestId('category-khana');
    expect(within(screen.getByTestId('category-khana')).getByText(home.noBest)).toBeTruthy();
    await tapCard('khana');
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/play/khana'));
    expect(storage.data).toEqual(before);
  });
});

describe('a card tap', () => {
  it.each(THEME_ORDER)('the %s card with no saved run pushes /play/%s and sends no action', async (id) => {
    await render(<Home />);
    await screen.findByTestId(`category-${id}`);
    await tapCard(id);
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledTimes(1));
    expect(mockRouter.push).toHaveBeenCalledWith(`/play/${id}`);
    expect(actions).toEqual([]);
    expect(screen.queryByTestId('resume-sheet')).toBeNull();
  });

  it('two quick taps on a card with no saved run push once; the guard clears when the home is focused again', async () => {
    await render(<Home />);
    await screen.findByTestId('category-filmy');
    await fireEvent.press(screen.getByTestId('category-filmy'));
    await fireEvent.press(screen.getByTestId('category-filmy'));
    await fireEvent.press(screen.getByTestId('category-khana'));
    await act(async () => undefined);
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
    // Back from the run: the home is focused again and taps work.
    await act(async () => {
      mockFocus.forEach((effect) => effect());
    });
    await fireEvent.press(screen.getByTestId('category-khana'));
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledTimes(2));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/play/khana');
  });

  it('a push that never navigates does not strand the guard: it clears after a second', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    try {
      await render(<Home />);
      await screen.findByTestId('category-filmy');
      await fireEvent.press(screen.getByTestId('category-filmy'));
      await act(async () => undefined);
      expect(mockRouter.push).toHaveBeenCalledTimes(1);
      await act(async () => {
        jest.advanceTimersByTime(1100);
      });
      await fireEvent.press(screen.getByTestId('category-filmy'));
      expect(mockRouter.push).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it("a finished run whose slot changed before the tap is 'changed': nothing is sent and it does not navigate", async () => {
    await finish('cricket', 'classic');
    await render(<Home />);
    await screen.findByTestId('category-cricket');
    // Another tab starts a new run on the slot after the home read it.
    const view = await mockInner.inspect('cricket', 'classic');
    if (view.kind !== 'terminal') throw new Error('not finished');
    await mockInner.act('cricket', 'classic', view.doc, { type: 'newRun' });
    actions = [];
    await tapCard('cricket');
    await act(async () => undefined);
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(newRuns()).toEqual([]);
    // The cards were read again: the other tab's run is now saved.
    await waitFor(() => expect(within(screen.getByTestId('category-cricket')).getByText(home.runSaved)).toBeTruthy());
  });

  it('the Adventure card with no saved run pushes /play/adventure', async () => {
    await render(<Home />);
    await screen.findByTestId('category-adventure');
    await tapCard('adventure');
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/play/adventure'));
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
  });

  it('a finished run starts a new one through chooseSlot, then goes in', async () => {
    const ended = await finish('cricket', 'classic');
    actions = [];
    await render(<Home />);
    await screen.findByTestId('category-cricket');
    await tapCard('cricket');
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/play/cricket'));
    expect(newRuns()).toEqual(['cricket:classic:newRun']);
    expect((await docOf('cricket', 'classic')).runId).not.toBe(ended.runId);
  });

  it('two quick taps on a finished run send one newRun and one navigation', async () => {
    await finish('cricket', 'classic');
    actions = [];
    let release!: () => void;
    gate = new Promise((resolve) => (release = resolve));
    await render(<Home />);
    await screen.findByTestId('category-cricket');
    // The second press lands while the first is still held at newRun.
    await fireEvent.press(screen.getByTestId('category-cricket'));
    await fireEvent.press(screen.getByTestId('category-cricket'));
    expect(mockRouter.push).not.toHaveBeenCalled();
    release();
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledTimes(1));
    await act(async () => undefined);
    expect(newRuns()).toHaveLength(1);
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
  });
});

describe('the Resume / Start fresh prompt', () => {
  it('opens over a saved Classic run with the category, its line and the labels from the plan', async () => {
    await seed('filmy', 'classic', { hits: 2, lost: 3 });
    await render(<Home />);
    await screen.findByText(home.runSaved);
    await tapCard('filmy');
    const sheet = await screen.findByTestId('resume-sheet');
    expect(within(sheet).getByText(home.promptTitle('Filmy'))).toBeTruthy();
    expect(within(sheet).getByText(home.classicRun(2, 4))).toBeTruthy();
    expect(within(sheet).getByText(home.startFreshNote)).toBeTruthy();
    expect(within(sheet).queryByText(home.startFreshNoteNotSaved)).toBeNull();
    expect(screen.getByTestId('resume-run').props.accessibilityLabel).toBe('Resume Filmy run: 2 hits, 4 lives left');
    expect(screen.getByTestId('start-fresh').props.accessibilityLabel).toBe('Start a fresh Filmy run');
    expect(screen.getByTestId('resume-close').props.accessibilityLabel).toBe('Close');
    const close = StyleSheet.flatten(screen.getByTestId('resume-close').props.style);
    expect([close.width, close.height]).toEqual([44, 44]);
    // Opening it changes nothing.
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(newRuns()).toEqual([]);
  });

  it('opens for Adventure with its Level and no category glyph', async () => {
    await seed('adventure', 'adventure', { hits: 1, lost: 2 });
    await render(<Home />);
    await screen.findByText(adventure.chipSaved);
    await tapCard('adventure');
    const sheet = await screen.findByTestId('resume-sheet');
    expect(within(sheet).getByText(home.promptTitle('Adventure'))).toBeTruthy();
    expect(within(sheet).getByText(adventure.run(2, 5))).toBeTruthy();
    expect(screen.getByTestId('resume-run').props.accessibilityLabel).toBe('Resume Adventure run: Level 2, 5 lives left');
    expect(screen.getByTestId('start-fresh').props.accessibilityLabel).toBe('Start a fresh Adventure run');
  });

  it('Resume goes in without ending the run', async () => {
    const saved = await seed('filmy', 'classic', { hits: 1 });
    actions = [];
    await render(<Home />);
    await screen.findByText(home.runSaved);
    await tapCard('filmy');
    await fireEvent.press(await screen.findByTestId('resume-run'));
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/play/filmy'));
    expect(screen.queryByTestId('resume-sheet')).toBeNull();
    expect(newRuns()).toEqual([]);
    expect((await docOf('filmy', 'classic')).runId).toBe(saved.runId);
  });

  it('Start fresh sends one newRun and goes in, with no second confirmation, keeping the best', async () => {
    const saved = await seed('filmy', 'classic', { hits: 2 });
    actions = [];
    await render(<Home />);
    await screen.findByText(home.runSaved);
    await tapCard('filmy');
    await pressStartFresh();
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/play/filmy'));
    expect(newRuns()).toEqual(['filmy:classic:newRun']);
    const fresh = await docOf('filmy', 'classic');
    expect(fresh.runId).not.toBe(saved.runId);
    expect(fresh.run.hits).toBe(0);
    expect(fresh.best).toMatchObject({ hits: 2 });
    expect(screen.queryByTestId('resume-sheet')).toBeNull();
  });

  it.each([
    ['filmy', 'classic'],
    ['adventure', 'adventure'],
  ] as const)(`ignores Start fresh for ${MOTION.tapGuardMs}ms after the %s prompt opens, so a double tap keeps the run`, async (scope, mode) => {
    const saved = await seed(scope, mode, { hits: 1 });
    actions = [];
    await render(<Home />);
    await screen.findByTestId(`category-${scope}`);
    jest.useFakeTimers({ now: 1_000_000, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    try {
      const tapped = Date.now();
      await tapCard(scope);
      await screen.findByTestId('resume-sheet');
      const opened = Date.now();

      jest.setSystemTime(tapped + MOTION.tapGuardMs - 1);
      await fireEvent.press(screen.getByTestId('start-fresh'));
      await act(async () => undefined);
      expect(screen.getByTestId('resume-sheet')).toBeTruthy();
      expect(newRuns()).toEqual([]);
      expect((await docOf(scope, mode)).runId).toBe(saved.runId);

      jest.setSystemTime(opened + MOTION.tapGuardMs);
      await fireEvent.press(screen.getByTestId('start-fresh'));
      await waitFor(() => expect(mockRouter.push).toHaveBeenCalledTimes(1));
      expect(newRuns()).toEqual([`${scope}:${mode}:newRun`]);
    } finally {
      jest.useRealTimers();
    }
  });

  it('Start fresh on Adventure starts a new Adventure run at Level 1', async () => {
    await seed('adventure', 'adventure', { hits: 2 });
    actions = [];
    await render(<Home />);
    await screen.findByText(adventure.chipSaved);
    await tapCard('adventure');
    await pressStartFresh();
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/play/adventure'));
    expect(newRuns()).toEqual(['adventure:adventure:newRun']);
    expect((await docOf('adventure', 'adventure')).run.hits).toBe(0);
  });

  it('two quick Start fresh taps send one newRun and one navigation', async () => {
    await seed('khana', 'classic', { hits: 1 });
    actions = [];
    await render(<Home />);
    await screen.findByText(home.runSaved);
    await tapCard('khana');
    await screen.findByTestId('start-fresh');
    let release!: () => void;
    gate = new Promise((resolve) => (release = resolve));
    await pressStartFresh(2);
    expect(mockRouter.push).not.toHaveBeenCalled();
    release();
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledTimes(1));
    await act(async () => undefined);
    expect(newRuns()).toHaveLength(1);
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
  });

  it('Close, the scrim and Android back close it and change nothing', async () => {
    const saved = await seed('safar', 'classic', { hits: 1 });
    actions = [];
    await render(<Home />);
    await screen.findByText(home.runSaved);
    const before = new Map(storage.data);
    const closers: [string, () => Promise<unknown> | void][] = [
      ['Close', () => fireEvent.press(screen.getByTestId('resume-close'))],
      ['scrim', () => fireEvent.press(screen.getByTestId('resume-scrim', { includeHiddenElements: true }))],
      ['Android back', () => act(() => modalOf(screen.getByTestId('resume-sheet')).props.onRequestClose())],
    ];
    for (const [, close] of closers) {
      await tapCard('safar');
      await screen.findByTestId('resume-sheet');
      await close();
      await waitFor(() => expect(screen.queryByTestId('resume-sheet')).toBeNull());
    }
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(actions).toEqual([]);
    expect(storage.data).toEqual(before);
    expect((await docOf('safar', 'classic')).runId).toBe(saved.runId);
    // The card still says the run is saved.
    expect(within(screen.getByTestId('category-safar')).getByText(home.runSaved)).toBeTruthy();
  });

  it('an open prompt reads its text from the refreshed cards when the app returns', async () => {
    const handlers: { onReturn: () => void }[] = [];
    const off = jest.fn();
    jest.spyOn(device, 'subscribeLifecycle').mockImplementation((h) => {
      handlers.push(h as { onReturn: () => void });
      return off;
    });
    await seed('khana', 'classic', { hits: 1 });
    await render(<Home />);
    await screen.findByText(home.runSaved);
    await tapCard('khana');
    const sheet = await screen.findByTestId('resume-sheet');
    expect(within(sheet).getByText(home.classicRun(1, RUN_LIVES_MARKS))).toBeTruthy();
    // Another tab plays a word while the app is away.
    await seed('khana', 'classic', { hits: 1 });
    await act(async () => handlers[handlers.length - 1].onReturn());
    await waitFor(() => expect(within(screen.getByTestId('resume-sheet')).getByText(home.classicRun(2, RUN_LIVES_MARKS))).toBeTruthy());
    // Resume and Start fresh now act on the run the player can see.
    expect(screen.getByTestId('resume-run').props.accessibilityLabel).toBe('Resume Khana run: 2 hits, 7 lives left');
  });

  it('stops listening for the app returning when the home goes away', async () => {
    const off = jest.fn();
    jest.spyOn(device, 'subscribeLifecycle').mockReturnValue(off);
    await render(<Home />);
    await screen.findByTestId('category-adventure');
    expect(off).not.toHaveBeenCalled();
    await screen.unmount();
    expect(off).toHaveBeenCalled();
  });

  it('Close is off while Start fresh is running, so it cannot hide the result', async () => {
    await seed('khana', 'classic', { hits: 1 });
    await render(<Home />);
    await screen.findByText(home.runSaved);
    await tapCard('khana');
    let release!: () => void;
    gate = new Promise((resolve) => (release = resolve));
    await pressStartFresh();
    await fireEvent.press(screen.getByTestId('resume-close'));
    await fireEvent.press(screen.getByTestId('resume-scrim', { includeHiddenElements: true }));
    expect(screen.getByTestId('resume-sheet')).toBeTruthy();
    release();
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/play/khana'));
  });

  it("a 'changed' result closes the prompt, refreshes the cards and does not navigate", async () => {
    await seed('khana', 'classic', { hits: 1 });
    await render(<Home />);
    await screen.findByText(home.runSaved);
    await tapCard('khana');
    await screen.findByTestId('resume-sheet');
    // Another tab starts a new run while the prompt is open.
    const seen = await docOf('khana', 'classic');
    await mockInner.act('khana', 'classic', seen, { type: 'newRun' });
    actions = [];
    await pressStartFresh();
    await waitFor(() => expect(screen.queryByTestId('resume-sheet')).toBeNull());
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(newRuns()).toEqual([]);
    // Refreshed: the new run has no hits, but is saved and resumable.
    expect(within(screen.getByTestId('category-khana')).getByText(home.classicRun(0, RUN_LIVES_MARKS))).toBeTruthy();
  });
});

describe('?play=<category>', () => {
  it('acts as one tap on that card, then clears the parameter', async () => {
    mockParams = { play: 'khana' };
    await render(<Home />);
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/play/khana'));
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
    expect(mockRouter.setParams).toHaveBeenCalledWith({ play: undefined });
    expect(actions).toEqual([]);
  });

  it('opens the prompt on a saved run and never ends it', async () => {
    const saved = await seed('khana', 'classic', { hits: 1 });
    actions = [];
    mockParams = { play: 'khana' };
    await render(<Home />);
    await screen.findByTestId('resume-sheet');
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(newRuns()).toEqual([]);
    expect((await docOf('khana', 'classic')).runId).toBe(saved.runId);
    expect(mockRouter.setParams).toHaveBeenCalledWith({ play: undefined });
  });

  it('goes in on a finished Classic run without a newRun: a link never starts or ends a run', async () => {
    const ended = await finish('cricket', 'classic');
    actions = [];
    mockParams = { play: 'cricket' };
    await render(<Home />);
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/play/cricket'));
    expect(actions).toEqual([]);
    expect((await mockInner.inspect('cricket', 'classic')).kind).toBe('terminal');
    expect(ended.runId).toBeTruthy();
  });

  it('acts once even when the screen refreshes with the parameter still set', async () => {
    mockParams = { play: 'khana' };
    await render(<Home />);
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledTimes(1));
    // Back from the run, the parameter is still in the (mocked) URL and the cards are read again.
    await act(async () => {
      mockFocus.forEach((effect) => effect());
    });
    await act(async () => undefined);
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
  });

  it.each(['nope', 'adventure', '', 'filmy/easy'])('ignores %j: no tap, nothing opened, the parameter cleared', async (value) => {
    mockParams = { play: value };
    await render(<Home />);
    await screen.findByTestId('category-adventure');
    await act(async () => undefined);
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(actions).toEqual([]);
    expect(screen.queryByTestId('resume-sheet')).toBeNull();
    if (value) expect(mockRouter.setParams).toHaveBeenCalledWith({ play: undefined });
  });

  // `dismissTo` can land on a home that was already there (#257): its cards may be out of date.
  describe('on a home already on screen', () => {
    /** The link arrives after the cards were read and the run changed. */
    async function arrive(change: () => Promise<unknown>) {
      const view = await render(<Home />);
      await screen.findByTestId('category-adventure');
      await act(async () => undefined);
      await act(async () => void (await change()));
      mockParams = { play: 'khana' };
      await view.rerender(<Home />);
    }

    it('asks about a run started since the cards were read', async () => {
      await arrive(() => seed('khana', 'classic', { hits: 1 }));
      await screen.findByTestId('resume-sheet');
      expect(mockRouter.push).not.toHaveBeenCalled();
    });

    it('goes in when the run ended since the cards were read', async () => {
      await seed('khana', 'classic', { hits: 1 });
      await arrive(() => finish('khana', 'classic'));
      await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/play/khana'));
      expect(screen.queryByTestId('resume-sheet')).toBeNull();
    });
  });

  it('takes the first value of a repeated parameter', async () => {
    mockParams = { play: ['safar', 'khana'] };
    await render(<Home />);
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/play/safar'));
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
  });
});

describe('a slot that cannot be saved', () => {
  it('shows the saving-off notice when a run only exists in memory', async () => {
    storage.failWrites = true;
    await mockInner.open('filmy', 'classic');
    await render(<Home />);
    const notice = await screen.findByTestId('saving-off-notice');
    expect(within(notice).getByText(unsaved.homeTitle)).toBeTruthy();
    expect(within(notice).getByText(unsaved.homeBody)).toBeTruthy();
    // The card must not claim the run is saved.
    const card = screen.getByTestId('category-filmy');
    expect(within(card).getByText(home.runNotSaved)).toBeTruthy();
    expect(within(card).queryByText(home.runSaved)).toBeNull();
    expect(card.props.accessibilityLabel).toBe('Filmy: run not saved, 0 hits, 7 lives left');
  });

  it('still shows every card, with the notice, when the store throws while inspecting', async () => {
    mockInner.inspect = () => Promise.reject(new Error('boom'));
    await render(<Home />);
    await screen.findByTestId('saving-off-notice');
    for (const id of [...THEME_ORDER, 'adventure']) expect(screen.getByTestId(`category-${id}`)).toBeTruthy();
    await tapCard('adventure');
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/play/adventure'));
  });

  it('the prompt for a run only in memory says it is not saved and does not promise the best', async () => {
    storage.failWrites = true;
    await mockInner.open('filmy', 'classic');
    await render(<Home />);
    await screen.findByTestId('saving-off-notice');
    await tapCard('filmy');
    const sheet = await screen.findByTestId('resume-sheet');
    expect(within(sheet).getByText(home.promptTitleNotSaved('Filmy'))).toBeTruthy();
    expect(within(sheet).getByText(home.startFreshNoteNotSaved)).toBeTruthy();
    expect(within(sheet).queryByText(home.startFreshNote)).toBeNull();
  });

  it('shows the notice when storage cannot be read, and the cards still start a run', async () => {
    storage.unreadable.add(keys.run('safar', 'classic'));
    await render(<Home />);
    await screen.findByTestId('saving-off-notice');
    expect(within(screen.getByTestId('category-safar')).getByText(home.bestUnavailable)).toBeTruthy();
    await tapCard('safar');
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/play/safar'));
  });
});
