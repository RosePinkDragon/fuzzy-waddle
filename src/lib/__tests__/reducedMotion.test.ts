/**
 * #112: the app's one reduce-motion source. The factory is tested with a fake platform; the default instance
 * is checked against the jest preset's `AccessibilityInfo` mock.
 */
import { act, renderHook } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';

import { createReducedMotionSource, type ReducedMotionEnv } from '../reducedMotion';

/** A fake platform: the test decides when the query answers and when a change event fires. */
function fakeEnv(seed = false) {
  let answer: (v: boolean) => void = () => undefined;
  let fail: (e: unknown) => void = () => undefined;
  let emit: (v: boolean) => void = () => undefined;
  const remove = jest.fn();
  const listen = jest.fn((fn: (v: boolean) => void) => {
    emit = fn;
    return { remove };
  });
  const query = jest.fn(
    () =>
      new Promise<boolean>((resolve, reject) => {
        answer = resolve;
        fail = reject;
      }),
  );
  const env: ReducedMotionEnv = { seed, query, listen };
  return {
    env,
    listen,
    query,
    remove,
    answer: (v: boolean) => answer(v),
    reject: (e: unknown) => fail(e),
    emit: (v: boolean) => emit(v),
  };
}

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

describe('createReducedMotionSource', () => {
  it('starts at the seed and notifies once when the query answers true', async () => {
    const f = fakeEnv(false);
    const source = createReducedMotionSource(f.env);
    const sub = jest.fn();
    source.subscribe(sub);
    expect(source.get()).toBe(false);
    f.answer(true);
    await flush();
    expect(source.get()).toBe(true);
    expect(sub).toHaveBeenCalledTimes(1);
  });

  it('does not notify when the query agrees with the seed', async () => {
    const f = fakeEnv(false);
    const source = createReducedMotionSource(f.env);
    const sub = jest.fn();
    source.subscribe(sub);
    f.answer(false);
    await flush();
    expect(sub).not.toHaveBeenCalled();
  });

  it('follows change events and ignores a repeat of the same value', () => {
    const f = fakeEnv(false);
    const source = createReducedMotionSource(f.env);
    const sub = jest.fn();
    source.subscribe(sub);
    f.emit(true);
    expect(source.get()).toBe(true);
    f.emit(true);
    expect(sub).toHaveBeenCalledTimes(1);
    f.emit(false);
    expect(source.get()).toBe(false);
    expect(sub).toHaveBeenCalledTimes(2);
  });

  it('lets a change event beat a query answer that arrives later', async () => {
    const f = fakeEnv(false);
    const source = createReducedMotionSource(f.env);
    source.start();
    f.emit(true);
    f.answer(false); // the stale answer, asked before the change
    await flush();
    expect(source.get()).toBe(true);
  });

  it('keeps the current value when the query fails', async () => {
    const f = fakeEnv(true);
    const source = createReducedMotionSource(f.env);
    source.start();
    f.reject(new Error('no native module'));
    await flush();
    expect(source.get()).toBe(true);
  });

  it('returns a web seed of true synchronously, before any query answers', () => {
    const source = createReducedMotionSource(fakeEnv(true).env);
    expect(source.get()).toBe(true);
  });

  it('attaches one platform listener for any number of subscribers', () => {
    const f = fakeEnv();
    const source = createReducedMotionSource(f.env);
    const a = jest.fn();
    const b = jest.fn();
    const c = jest.fn();
    const offA = source.subscribe(a);
    source.subscribe(b);
    source.subscribe(c);
    source.get();
    expect(f.listen).toHaveBeenCalledTimes(1);
    expect(f.query).toHaveBeenCalledTimes(1);
    offA();
    f.emit(true);
    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledTimes(1);
    expect(c).toHaveBeenCalledTimes(1);
    expect(f.remove).not.toHaveBeenCalled();
  });

  it('removes the platform listener and drops subscribers on dispose', () => {
    const f = fakeEnv();
    const source = createReducedMotionSource(f.env);
    const sub = jest.fn();
    source.subscribe(sub);
    source.dispose();
    expect(f.remove).toHaveBeenCalledTimes(1);
    f.emit(true);
    expect(sub).not.toHaveBeenCalled();
  });

  it('copes with a platform that returns no subscription (the web without matchMedia)', () => {
    const env: ReducedMotionEnv = { seed: false, query: () => Promise.resolve(true), listen: () => undefined };
    const source = createReducedMotionSource(env);
    source.start();
    expect(() => source.dispose()).not.toThrow();
  });
});

describe('the default instance', () => {
  it('listens to reduceMotionChanged exactly once and reports a live change', async () => {
    const add = AccessibilityInfo.addEventListener as jest.Mock;
    add.mockClear();
    let handler: (v: boolean) => void = () => undefined;
    add.mockImplementation((_name: string, fn: (v: boolean) => void) => {
      handler = fn;
      return { remove: jest.fn() };
    });
    let mod: typeof import('../reducedMotion') | undefined;
    jest.isolateModules(() => {
      mod = jest.requireActual('../reducedMotion');
    });
    const source = mod!.reducedMotion;
    source.get();
    source.subscribe(() => undefined);
    expect(add).toHaveBeenCalledTimes(1);
    expect(add.mock.calls[0][0]).toBe('reduceMotionChanged');
    handler(true);
    expect(source.get()).toBe(true);
    source.dispose();
  });
});

describe('the default instance on the web', () => {
  const realMatchMedia = (globalThis as { window?: { matchMedia?: unknown } }).window?.matchMedia;
  const globals = globalThis as unknown as { window?: Record<string, unknown> };
  let hadWindow = false;

  afterEach(() => {
    if (!hadWindow) delete globals.window;
    else if (globals.window) globals.window.matchMedia = realMatchMedia;
  });

  /** Loads a fresh copy of the module on a fake web platform whose media query answers `matches`. */
  function loadOnWeb(matches: boolean) {
    hadWindow = typeof globals.window !== 'undefined';
    if (!hadWindow) globals.window = {};
    const matchMedia = jest.fn(() => ({ matches }));
    globals.window!.matchMedia = matchMedia;
    let mod: typeof import('../reducedMotion') | undefined;
    let freshAdd: jest.Mock | undefined;
    jest.isolateModules(() => {
      // The isolated registry holds its own copy of react-native, so set the platform on that copy.
      const rn = jest.requireActual('react-native') as typeof import('react-native');
      (rn.Platform as { OS: string }).OS = 'web';
      freshAdd = rn.AccessibilityInfo.addEventListener as jest.Mock;
      freshAdd.mockClear();
      freshAdd.mockImplementation(() => ({ remove: jest.fn() }));
      mod = jest.requireActual('../reducedMotion');
    });
    return { source: mod!.reducedMotion, matchMedia, add: freshAdd! };
  }

  it('reports reduce motion on the first read, before any query answers', () => {
    const { source, matchMedia } = loadOnWeb(true);
    // No await: the browser answered synchronously, so the first frame is already right.
    expect(source.get()).toBe(true);
    expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
    source.dispose();
  });

  it('reports motion on when the browser setting is off', () => {
    const { source } = loadOnWeb(false);
    expect(source.get()).toBe(false);
    source.dispose();
  });

  it('attaches the platform listener when the module loads, before anything reads it', () => {
    const { source, add } = loadOnWeb(true);
    expect(add).toHaveBeenCalledTimes(1);
    expect(add.mock.calls[0][0]).toBe('reduceMotionChanged');
    source.dispose();
  });
});

describe('useReduceMotion', () => {
  it('flips when the source changes', async () => {
    const f = fakeEnv(false);
    const source = createReducedMotionSource(f.env);
    const { result } = await renderHook(() => useReduceMotion(source));
    expect(result.current).toBe(false);
    await act(async () => f.emit(true));
    expect(result.current).toBe(true);
    await act(async () => f.emit(false));
    expect(result.current).toBe(false);
  });

  it('reads a web seed on the very first render', async () => {
    const source = createReducedMotionSource(fakeEnv(true).env);
    const { result } = await renderHook(() => useReduceMotion(source));
    expect(result.current).toBe(true);
  });
});
