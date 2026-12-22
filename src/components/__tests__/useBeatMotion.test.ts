/**
 * #116: the web pulse and the relief fade, with their reduced forms. The Reanimated mock lists every value
 * set on a shared value.
 */
import { renderHook } from '@testing-library/react-native';
import { Platform } from 'react-native';
import * as Reanimated from 'react-native-reanimated';

import type { Beat } from '@/hooks/useBeat';
import { MOTION, RELIEF_FADE_FROM } from '@/themes/motion';

import { useBeatMotion, useSceneAnimate } from '../useBeatMotion';

const { ReduceMotion } = Reanimated;
// Only the Jest stand-in has this list.
const { sharedValueSets } = Reanimated as unknown as { sharedValueSets: unknown[] };

const step = (to: number, duration: number) => ({ kind: 'timing', to, duration, reduceMotion: ReduceMotion.Never });
const PULSE = { kind: 'sequence', steps: [step(1.05, 150), step(1, 150), step(1.03, 120), step(1, 180)] };
const LAST: Beat = { kind: 'lastLife', n: 1 };

beforeEach(() => {
  sharedValueSets.length = 0;
});
afterEach(() => {
  jest.restoreAllMocks();
});

/** Mounts with no beat, then plays `beat`. */
async function play(beat: Beat, reduced = false) {
  const hook = await renderHook(({ b }: { b: Beat | null }) => useBeatMotion(b, reduced), { initialProps: { b: null as Beat | null } });
  await hook.rerender({ b: beat });
  return hook;
}

describe('useBeatMotion', () => {
  it('pulses on web once per beat, over MOTION.pulseMs', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const hook = await play(LAST);
    await hook.rerender({ b: { ...LAST } });
    expect(sharedValueSets).toEqual([PULSE]);
    await hook.rerender({ b: { kind: 'lastLife', n: 2 } });
    expect(sharedValueSets).toEqual([PULSE, PULSE]);
  });

  it('never zooms on a phone, or under reduce motion', async () => {
    await play(LAST);
    jest.replaceProperty(Platform, 'OS', 'web');
    await play(LAST, true);
    expect(sharedValueSets).toEqual([]);
  });

  it('stays still for a beat that was already there on mount', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await renderHook(() => useBeatMotion(LAST, false));
    await renderHook(() => useBeatMotion({ kind: 'relief', n: 4 }, false));
    expect(sharedValueSets).toEqual([]);
  });

  it.each([
    [false, MOTION.reliefMs],
    [true, MOTION.reducedFadeMs],
  ])('fades the sign in on relief (reduce motion %s: %i ms)', async (reduced, ms) => {
    await play({ kind: 'relief', n: 1 }, reduced);
    expect(sharedValueSets).toEqual([RELIEF_FADE_FROM, step(1, ms)]);
  });
});

describe('useSceneAnimate', () => {
  it('is off on mount and on a new word, and on once lives have moved', async () => {
    const hook = await renderHook((p: { id: string; lives: number }) => useSceneAnimate(p.id, p.lives), { initialProps: { id: 'don', lives: 3 } });
    expect(hook.result.current).toBe(false);
    await hook.rerender({ id: 'don', lives: 2 });
    expect(hook.result.current).toBe(true);
    // Back to where the word started (Undo) still animates.
    await hook.rerender({ id: 'don', lives: 3 });
    expect(hook.result.current).toBe(true);
    // Lives won back arrive with the next word: no animation.
    await hook.rerender({ id: 'roja', lives: 5 });
    expect(hook.result.current).toBe(false);
  });
});
