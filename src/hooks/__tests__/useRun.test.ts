/**
 * `useRun` joins a saved run to the run route. These tests render the hook (RNTL `renderHook`) over a real
 * run store on an in-memory storage, and "restart the app" by mounting again over a new store.
 * They check the integration: no extra draw, no duplicate reward, no resurrected run, and that nothing but
 * `run:*` documents is written.
 */
import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { StrictMode } from 'react';
import { AppState } from 'react-native';

import { recovery, wordReplaced } from '@/copy/strings';
import { ALPHABET, lettersOf } from '@/game/answer';
import { UNDO } from '@/game/powerUps';
import { livesLeft } from '@/game/run';
import { seededRng } from '@/game/rng';
import { bankContent, BANK_WORDS, MIXED_WORDS, scopedContent } from '@/game/__tests__/helpers';
import type { Difficulty, RunMode, RunScope, ThemeId } from '@/game/types';
import { markRecoveryShown, resetRecoveryRegistry } from '@/lib/runController';
import { createRunStore, type RawStorage, type RunStore } from '@/lib/runStore';
import { keys, type RawRead } from '@/lib/storage';

import { useRun } from '../useRun';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
const mockRouter = { push: jest.fn(), replace: jest.fn() };
let mockTheme = 'cricket';
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    useRouter: () => mockRouter,
    useLocalSearchParams: () => ({ theme: mockTheme }),
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
    Redirect: () => null,
  };
});
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium', Heavy: 'heavy' },
}));

// A short ladder: the second word is the first boss round.
beforeAll(() => {
  process.env.EXPO_PUBLIC_TEST_LADDER = '1';
});
afterAll(() => {
  delete process.env.EXPO_PUBLIC_TEST_LADDER;
});
beforeEach(() => {
  resetRecoveryRegistry();
  jest.clearAllMocks();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const PAUSE = 1100;

class FakeStorage implements RawStorage {
  data = new Map<string, string>();
  failWrites = false;
  writes: string[] = [];

  async read(key: string): Promise<RawRead> {
    return { ok: true, raw: this.data.get(key) ?? null };
  }

  async write(key: string, raw: string): Promise<boolean> {
    if (this.failWrites) return false;
    this.data.set(key, raw);
    this.writes.push(key);
    return true;
  }
}

/** A store over the storage that counts what reaches it. */
function makeStore(storage: FakeStorage, seed = 1) {
  const calls = { open: 0, act: [] as string[] };
  const inner = createRunStore({
    storage,
    rng: seededRng(seed),
    content: bankContent(BANK_WORDS),
    newRunId: (() => {
      let n = 0;
      return () => `run-${seed}-${(n += 1)}`;
    })(),
  });
  const store: RunStore = {
    inspect: (t, d) => inner.inspect(t, d),
    open: (t, d) => {
      calls.open += 1;
      return inner.open(t, d);
    },
    act: async (t, d, seen, action) => {
      const result = await inner.act(t, d, seen, action);
      calls.act.push(`${action.type}:${result.kind}`);
      return result;
    },
  };
  return { store, calls };
}

/** Mounts the hook on a store over `storage` (a new store is a restarted app) and waits for it to settle. */
async function mount(storage: FakeStorage, { theme = 'filmy', difficulty = 'easy', seed = 1 }: { theme?: ThemeId; difficulty?: Difficulty; seed?: number } = {}) {
  const { store, calls } = makeStore(storage, seed);
  const hook = await renderHook(() => useRun(theme, difficulty, { store, pauseMs: PAUSE }));
  await waitFor(() => expect(hook.result.current.phase).not.toBe('loading'));
  return { hook, calls, store };
}

type Mounted = Awaited<ReturnType<typeof mount>>;
const game = (m: Mounted) => m.hook.result.current;
const answerOf = (m: Mounted) => game(m).run!.current!.word.answer;
const press = (m: Mounted, letter: string) => act(async () => game(m).press(letter));
const wrongLetters = (m: Mounted) => ALPHABET.filter((l) => !lettersOf(answerOf(m)).has(l));
async function solve(m: Mounted) {
  for (const l of lettersOf(answerOf(m))) await press(m, l);
}

describe('a run through the hook', () => {
  it('resumes the same word and guesses after a remount, and writes only run documents', async () => {
    const storage = new FakeStorage();
    const first = await mount(storage);
    const answer = answerOf(first);
    await press(first, wrongLetters(first)[0]);
    await press(first, [...lettersOf(answer)][0]);
    const before = game(first).doc!;
    await first.hook.unmount();

    const second = await mount(storage, { seed: 7 });
    expect(game(second).doc).toEqual(before);
    expect(answerOf(second)).toBe(answer);
    expect(second.calls.open).toBe(1);
    expect(storage.writes.length).toBeGreaterThan(0);
    expect(new Set(storage.writes)).toEqual(new Set([keys.run('filmy', 'easy')]));
    expect([...storage.data.keys()].every((k) => k.startsWith('run:'))).toBe(true);
  });

  it('opens once and draws once when mounted under StrictMode, whose effects run twice', async () => {
    const adds = jest.spyOn(AppState, 'addEventListener');
    const storage = new FakeStorage();
    const { store, calls } = makeStore(storage);
    const hook = await renderHook(() => useRun('filmy', 'easy', { store, pauseMs: PAUSE }), { wrapper: StrictMode });
    await waitFor(() => expect(hook.result.current.phase).toBe('ready'));
    expect(adds).toHaveBeenCalledTimes(2); // StrictMode really did mount, clean up and mount again
    expect(calls.open).toBe(1);
    expect(hook.result.current.doc!.revision).toBe(0);
    expect(hook.result.current.doc!.bag.remaining).toHaveLength(9);
    expect(storage.writes).toHaveLength(1);
  });

  it('plays the wrong-guess haptic once for a wrong letter and not for a right one', async () => {
    const m = await mount(new FakeStorage());
    await press(m, [...lettersOf(answerOf(m))][0]);
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    await press(m, wrongLetters(m)[0]);
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
  });

  it('says so when a write fails, and again when a later one lands', async () => {
    const storage = new FakeStorage();
    const m = await mount(storage);
    expect(game(m).saved).toBe(true);
    storage.failWrites = true;
    await press(m, wrongLetters(m)[0]);
    expect(game(m).saved).toBe(false);
    storage.failWrites = false;
    await press(m, wrongLetters(m)[1]);
    expect(game(m).saved).toBe(true);
  });

  it('enables a power-up from the clue rules the run was saved with, not the live ones', async () => {
    const storage = new FakeStorage();
    const first = await mount(storage);
    // Live Easy hides its extra clue, so the extra-clue power-up has something to do.
    expect(game(first).powerEnabled[1]).toBe(true);
    await first.hook.unmount();

    // The same run saved under rules with no hidden clue: nothing is left for the power-up to unlock.
    const key = keys.run('filmy', 'easy');
    const saved = JSON.parse(storage.data.get(key)!);
    saved.rules.clues = { showChips: true, shownClues: ['clue', 'extraClue'], hiddenClues: [] };
    storage.data.set(key, JSON.stringify(saved));
    const second = await mount(storage);
    expect(game(second).powerEnabled[1]).toBe(false);
    expect(game(second).powerEnabled[0]).toBe(true);
  });

  it('opens once more when the app goes to the background and comes back, however many return events arrive', async () => {
    const handlers: ((state: string) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
      handlers.push(handler as (state: string) => void);
      return { remove: jest.fn() };
    });
    const m = await mount(new FakeStorage());
    expect(m.calls.open).toBe(1);
    const emit = async (state: string) => act(async () => handlers.forEach((h) => h(state)));
    await emit('inactive');
    await emit('active');
    expect(m.calls.open).toBe(1);
    await emit('background');
    await emit('active');
    await emit('active');
    await waitFor(() => expect(m.calls.open).toBe(2));
    expect(game(m).doc!.revision).toBe(0);
  });

  it('continues a solved word once, even when the screen is remounted during the pause', async () => {
    jest.useFakeTimers();
    const storage = new FakeStorage();
    const first = await mount(storage);
    await solve(first);
    expect(game(first).run!.status).toBe('solved');
    await first.hook.unmount();
    await act(async () => jest.advanceTimersByTimeAsync(PAUSE * 2));
    expect(first.calls.act).not.toContain('continue:saved');

    const second = await mount(storage, { seed: 3 });
    expect(game(second).run!.status).toBe('solved');
    await act(async () => jest.advanceTimersByTimeAsync(PAUSE));
    await waitFor(() => expect(game(second).run!.status).toBe('playing'));
    expect(second.calls.act.filter((a) => a === 'continue:saved')).toHaveLength(1);
    expect(game(second).run!.hits).toBe(1);
    expect(game(second).doc!.bag.remaining).toHaveLength(8); // two words drawn from ten, once each
    await act(async () => jest.advanceTimersByTimeAsync(PAUSE * 3));
    expect(second.calls.act.filter((a) => a.startsWith('continue'))).toHaveLength(1);
  });

  it('shows a lost run as over after a remount and never plays on; only restart leaves it', async () => {
    const storage = new FakeStorage();
    const first = await mount(storage);
    for (const l of wrongLetters(first)) await press(first, l);
    expect(game(first).run!.status).toBe('over');
    await first.hook.unmount();

    const second = await mount(storage);
    expect(game(second).run!.status).toBe('over');
    expect(game(second).doc!.terminal?.reason).toBe('lost');
    const revision = game(second).doc!.revision;
    await press(second, 'A');
    expect(game(second).run!.status).toBe('over');
    expect(game(second).doc!.revision).toBe(revision);

    await act(async () => {
      await game(second).restart();
      await game(second).restart();
    });
    expect(game(second).run!.status).toBe('playing');
    expect(game(second).doc!.terminal).toBeNull();
    expect(second.calls.act.filter((a) => a === 'newRun:saved')).toHaveLength(1);
  });

  it('shows the replaced word once and clears it when dismissed', async () => {
    const storage = new FakeStorage();
    const first = await mount(storage);
    await first.hook.unmount();
    const id = game(first).run!.current!.word.id;
    storage.data.set(
      keys.run('filmy', 'easy'),
      storage.data
        .get(keys.run('filmy', 'easy'))!
        .replace(new RegExp(`"(id|last)":"${id}"`, 'g'), '"$1":"filmy-gone"'),
    );
    const second = await mount(storage, { seed: 2 });
    expect(game(second).notice).toMatchObject({ kind: 'wordReplaced' });
    expect(game(second).run!.current!.word.id).not.toBe('filmy-gone');
    await act(async () => game(second).dismissNotice());
    expect(game(second).notice).toBeNull();
  });
});

describe('lives beats (#116)', () => {
  const lives = (m: Mounted) => livesLeft(game(m).run!, game(m).doc!.rules.config);
  /** Misses until `left` lives remain. */
  async function missDownTo(m: Mounted, left: number) {
    const letters = wrongLetters(m).filter((l) => !game(m).run!.current!.wrong.includes(l));
    for (const l of letters.slice(0, lives(m) - left)) await press(m, l);
  }
  const buzzes = () => jest.mocked(Haptics.impactAsync).mock.calls.map(([style]) => style);
  const nextMiss = (m: Mounted) => wrongLetters(m).find((l) => !game(m).run!.current!.wrong.includes(l))!;

  it('fires lastLife once with the stronger buzz in place of the usual one, then fail', async () => {
    const m = await mount(new FakeStorage());
    await missDownTo(m, 2);
    expect(game(m).beat).toBeNull();
    jest.mocked(Haptics.impactAsync).mockClear();
    await press(m, nextMiss(m));
    expect(game(m).beat).toEqual({ kind: 'lastLife', n: 1 });
    expect(buzzes()).toEqual(['heavy']);

    await press(m, [...lettersOf(answerOf(m))][0]);
    expect(game(m).beat).toEqual({ kind: 'lastLife', n: 1 });
    await press(m, nextMiss(m));
    expect(game(m).run!.status).toBe('over');
    expect(game(m).beat).toEqual({ kind: 'fail', n: 2 });
    expect(buzzes()).toEqual(['heavy', 'medium']);
  });

  it('gives relief on Undo and takes the next key at once', async () => {
    const m = await mount(new FakeStorage());
    await missDownTo(m, 1);
    const key = nextMiss(m);
    await act(async () => {
      // No wait between the two: the relief beat holds nothing up.
      await Promise.all([game(m).usePower(UNDO), game(m).press(key)]);
    });
    expect(game(m).run!.current!.wrong).toContain(key);
    // Undo went 1 to 2 (relief), and the key then dropped back to 1.
    expect(game(m).beat).toEqual({ kind: 'lastLife', n: 3 });
  });

  it('reports relief for Undo on its own', async () => {
    const m = await mount(new FakeStorage());
    await missDownTo(m, 1);
    await act(async () => game(m).usePower(UNDO));
    expect(lives(m)).toBe(2);
    expect(game(m).beat).toEqual({ kind: 'relief', n: 2 });
  });

  it('has no beat or buzz on a remount or an app restart at one life', async () => {
    const storage = new FakeStorage();
    const first = await mount(storage);
    await missDownTo(first, 1);
    await first.hook.unmount();
    jest.mocked(Haptics.impactAsync).mockClear();

    const second = await mount(storage, { seed: 7 });
    expect(lives(second)).toBe(1);
    expect(game(second).beat).toBeNull();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });

  it('adds no beat when a solved word is continued and lives come back', async () => {
    jest.useFakeTimers();
    const m = await mount(new FakeStorage());
    await missDownTo(m, 1);
    await solve(m);
    expect(lives(m)).toBe(1);
    const beat = game(m).beat;
    await act(async () => jest.advanceTimersByTimeAsync(PAUSE));
    await waitFor(() => expect(game(m).run!.status).toBe('playing'));
    expect(lives(m)).toBe(3);
    expect(game(m).beat).toBe(beat);
  });

  it('adds no beat for a boss win or the refilled next word', async () => {
    jest.useFakeTimers();
    const m = await mount(new FakeStorage());
    await solve(m);
    await act(async () => jest.advanceTimersByTimeAsync(PAUSE));
    await waitFor(() => expect(game(m).run!.current!.isBoss).toBe(true));
    await missDownTo(m, 1);
    const beat = game(m).beat;
    await solve(m);
    expect(game(m).run!.status).toBe('milestone');
    await act(async () => game(m).keepPlaying());
    expect(lives(m)).toBe(9);
    expect(game(m).beat).toBe(beat);
  });

  it('plays no fail beat when a lost run is opened again', async () => {
    const storage = new FakeStorage();
    const first = await mount(storage);
    await missDownTo(first, 0);
    expect(game(first).beat?.kind).toBe('fail');
    await first.hook.unmount();

    const second = await mount(storage);
    await press(second, 'A');
    expect(game(second).run!.status).toBe('over');
    expect(game(second).beat).toBeNull();
  });
});

describe('recovery', () => {
  const corrupt = (storage: FakeStorage, ...difficulties: Difficulty[]) =>
    difficulties.forEach((d) => storage.data.set(keys.run('filmy', d), '{"schema":999}'));

  it('waits for the notice, then opens the slot with a new controller once it has been shown', async () => {
    const storage = new FakeStorage();
    corrupt(storage, 'medium');
    const m = await mount(storage, { difficulty: 'medium' });
    expect(game(m).phase).toBe('recoveryPending');
    expect(game(m).recovery).toMatchObject({ scope: 'filmy', mode: 'medium' });
    expect(m.calls.open).toBe(0);

    markRecoveryShown('filmy', 'medium');
    await m.hook.rerender(undefined);
    await waitFor(() => expect(game(m).phase).toBe('ready'));
    expect(game(m).doc!.revision).toBe(0);
    expect(game(m).run!.hits).toBe(0);
  });
});

describe('copy the sheets are built from', () => {
  it('gives one chip per refund over zero, named with the theme power-ups', () => {
    const names = ["Director's Cut", 'Trailer', 'Flashback', 'Censor Board'];
    expect(wordReplaced.refunds({ reveal: 1, clue: 0, remove: 0 }, names)).toEqual(["GOT BACK: 1 DIRECTOR'S CUT"]);
    expect(wordReplaced.refunds({ reveal: 2, clue: 1, remove: 1 }, names)).toEqual([
      "GOT BACK: 2 DIRECTOR'S CUT",
      'GOT BACK: 1 TRAILER',
      'GOT BACK: 1 CENSOR BOARD',
    ]);
    expect(wordReplaced.refunds({ reveal: 0, clue: 0, remove: 0 }, names)).toEqual([]);
  });

  it('keeps what was earned in the replaced-word notice, with or without a club', () => {
    expect(wordReplaced.body2(14, 4, 50)).toBe('Your 14 hits, 4 lives and 50 Cr Club are kept.');
    expect(wordReplaced.body2(1, 1, null)).toBe('Your 1 hit and 1 life are kept.');
  });

  it('leaves the bests line out of the recovery notice when no best survived', () => {
    expect(recovery.body(true)).toContain('Your bests stay as they were.');
    expect(recovery.body(false)).not.toContain('bests');
  });
});

describe('a run on any slot (#165)', () => {
  const SLOTS: [RunScope, RunMode][] = [
    ['filmy', 'classic'],
    ['adventure', 'adventure'],
  ];
  const mountAt = async (storage: FakeStorage, scope: RunScope, mode: RunMode, seed = 1) => {
    const store = createRunStore({ storage, rng: seededRng(seed), content: scopedContent(MIXED_WORDS), newRunId: () => `any-${seed}` });
    const hook = await renderHook(() => useRun(scope, mode, { store, pauseMs: PAUSE }));
    await waitFor(() => expect(hook.result.current.phase).not.toBe('loading'));
    return hook;
  };
  const wrongOf = (hook: Awaited<ReturnType<typeof mountAt>>) =>
    ALPHABET.find((l) => !lettersOf(hook.result.current.run!.current!.word.answer).has(l))!;

  it.each(SLOTS)('%s:%s resumes after a remount and writes only its own document', async (scope, mode) => {
    const storage = new FakeStorage();
    const first = await mountAt(storage, scope, mode);
    expect(first.result.current.doc).toMatchObject({ theme: scope, mode });
    await act(async () => first.result.current.press(wrongOf(first)));
    const before = first.result.current.doc!;
    expect(before.run.livesLost).toBe(1);
    await first.unmount();

    const second = await mountAt(storage, scope, mode, 9);
    expect(second.result.current.doc).toEqual(before);
    expect(new Set(storage.writes)).toEqual(new Set([keys.run(scope, mode)]));
  });

  it.each(SLOTS)('%s:%s holds on a recovery notice, then opens once it has been shown', async (scope, mode) => {
    const storage = new FakeStorage();
    storage.data.set(keys.run(scope, mode), JSON.stringify({ schema: 999 }));
    const hook = await mountAt(storage, scope, mode);
    expect(hook.result.current.phase).toBe('recoveryPending');
    expect(storage.writes).toEqual([]);

    markRecoveryShown(scope, mode);
    await hook.rerender(undefined);
    await waitFor(() => expect(hook.result.current.phase).toBe('ready'));
    expect(hook.result.current.doc).toMatchObject({ theme: scope, mode });
  });
});
