import AsyncStorage from '@react-native-async-storage/async-storage';

import { keys, load, readRaw, save, writeRaw } from '../storage';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

beforeEach(async () => {
  jest.restoreAllMocks();
  await AsyncStorage.clear();
});

describe('the test hook that slows a read (#113)', () => {
  const delay = globalThis as { __HANGMAN_READ_DELAY_MS__?: number };
  const hooks = process.env.EXPO_PUBLIC_TEST_HOOKS;
  afterEach(() => {
    delete delay.__HANGMAN_READ_DELAY_MS__;
    if (hooks === undefined) delete process.env.EXPO_PUBLIC_TEST_HOOKS;
    else process.env.EXPO_PUBLIC_TEST_HOOKS = hooks;
    jest.useRealTimers();
  });

  /** Whether a read has answered after `ms`. */
  async function answeredAfter(ms: number): Promise<boolean> {
    let answered = false;
    void readRaw('thing').then(() => (answered = true));
    await jest.advanceTimersByTimeAsync(ms);
    return answered;
  }

  it('holds a read back in a test build only', async () => {
    jest.useFakeTimers();
    delay.__HANGMAN_READ_DELAY_MS__ = 1000;
    delete process.env.EXPO_PUBLIC_TEST_HOOKS;
    expect(await answeredAfter(0)).toBe(true);
    process.env.EXPO_PUBLIC_TEST_HOOKS = '1';
    expect(await answeredAfter(999)).toBe(false);
    await jest.advanceTimersByTimeAsync(1000);
  });
});

describe('storage wrapper', () => {
  it('round-trips a value under the versioned prefix', async () => {
    await save('thing', { a: 1 });
    expect(await AsyncStorage.getItem('hangman:v1:thing')).toBe('{"a":1}');
    expect(await load('thing', null)).toEqual({ a: 1 });
  });

  it('returns the fallback for a missing key', async () => {
    expect(await load('missing', 'fallback')).toBe('fallback');
  });

  it('returns the fallback for corrupt JSON', async () => {
    await AsyncStorage.setItem('hangman:v1:bad', '{not json');
    expect(await load('bad', 42)).toBe(42);
  });

  it('returns the fallback when reading fails', async () => {
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('boom'));
    expect(await load('x', 'fb')).toBe('fb');
  });

  it('does not throw when writing fails', async () => {
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('full'));
    await expect(save('x', 1)).resolves.toBeUndefined();
  });

  it('keeps the key format stable (it is a persistence contract)', () => {
    expect(keys.bag('filmy', 'easy')).toBe('bag:filmy:easy');
    expect(keys.best('khana', 'hard')).toBe('best:khana:hard');
    expect(keys.run('filmy', 'medium')).toBe('run:filmy:medium');
    expect(keys.playerName).toBe('playerName');
  });
});

describe('raw reads and writes', () => {
  it('tells a missing key apart from a failed read', async () => {
    expect(await readRaw('absent')).toEqual({ ok: true, raw: null });
    await AsyncStorage.setItem('hangman:v1:there', 'text');
    expect(await readRaw('there')).toEqual({ ok: true, raw: 'text' });
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('boom'));
    expect(await readRaw('there')).toEqual({ ok: false });
  });

  it('reports whether a write completed', async () => {
    expect(await writeRaw('k', 'v')).toBe(true);
    expect(await AsyncStorage.getItem('hangman:v1:k')).toBe('v');
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('full'));
    expect(await writeRaw('k', 'w')).toBe(false);
    expect(await AsyncStorage.getItem('hangman:v1:k')).toBe('v');
  });
});
