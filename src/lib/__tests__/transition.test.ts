/**
 * #257: the maths of a move. The curves are read through React Native's own interpolation, which also rejects
 * a bad input range. A move is walked as the stack runs it: forward, the new card's progress goes 0 to 1;
 * back, the closing card's goes 1 to 0. Both screens read that one number.
 */
import { Animated } from 'react-native';

import { backgroundCurve, contentCurve, createMoveStore, moveMs, transitionFor, type Curve } from '@/lib/transition';
import { DEFAULT_TRANSITION, REDUCED_TRANSITION, type ScreenTransition } from '@/themes/motion';

const at = (curve: Curve, progress: number): number =>
  (new Animated.Value(progress).interpolate({ ...curve, extrapolate: 'clamp' }) as unknown as { __getValue(): number }).__getValue();

/** What is on show `t` ms into a move: each screen's content opacity and the top card's background. */
function frame(t: number, back: boolean, sameColor: boolean, timing: ScreenTransition = DEFAULT_TRANSITION) {
  const ms = moveMs(timing === REDUCED_TRANSITION);
  const progress = back ? 1 - t / ms : t / ms;
  const side = { sameColor, timing, ms };
  // Forward, the top card arrives. Back, it leaves.
  const top = at(contentCurve({ ...side, top: true, arriving: !back }), progress);
  const under = at(contentCurve({ ...side, top: false, arriving: back }), progress);
  return {
    old: back ? top : under,
    new: back ? under : top,
    top,
    under,
    topBg: at(backgroundCurve({ ...side, arriving: !back }), progress),
  };
}

const moves = [
  ['forward, one colour', false, true],
  ['back, one colour', true, true],
  ['forward, between colours', false, false],
  ['back, between colours', true, false],
] as const;

/** Every half millisecond of a move, frames never landing on a neat number. */
const times = (ms: number) => Array.from({ length: ms * 2 + 1 }, (_, i) => i / 2);

describe.each(moves)('a move %s', (_, back, sameColor) => {
  it.each([
    ['default', DEFAULT_TRANSITION],
    ['reduced', REDUCED_TRANSITION],
  ] as const)('starts on the old screen and ends on the new one (%s)', (_name, timing) => {
    const ms = moveMs(timing === REDUCED_TRANSITION);
    expect(frame(0, back, sameColor, timing)).toMatchObject({ old: 1, new: 0 });
    expect(frame(ms, back, sameColor, timing)).toMatchObject({ old: 0, new: 1 });
    // At rest the card in front is painted.
    expect(frame(back ? 0 : ms, back, sameColor, timing).topBg).toBe(1);
  });

  it.each([
    ['default', DEFAULT_TRANSITION],
    ['reduced', REDUCED_TRANSITION],
  ] as const)('never shows content over another colour, or half a background (%s)', (_name, timing) => {
    for (const t of times(moveMs(timing === REDUCED_TRANSITION))) {
      const f = frame(t, back, sameColor, timing);
      expect([0, 1]).toContain(f.topBg);
      if (sameColor) continue;
      if (f.top > 0.001) expect([t, f.topBg]).toEqual([t, 1]);
      if (f.under > 0.001) expect([t, f.topBg]).toEqual([t, 0]);
    }
  });
});

describe('the approved storyboard', () => {
  it('has the old screen out by 160 ms and the new one in from 80 to 280 ms, easing out, on one colour', () => {
    expect(frame(120, false, true).old).toBeCloseTo(0.25);
    expect(frame(160, false, true).old).toBeCloseTo(0);
    expect(frame(80, false, true).new).toBeCloseTo(0);
    expect(frame(180, false, true).new).toBeCloseTo(0.75); // half the time, three quarters of the way
    expect(frame(279, false, true).new).toBeLessThan(1);
  });

  it('swaps the background at 120 ms between colours, with no content on show in that frame', () => {
    expect(frame(119, false, false)).toMatchObject({ topBg: 0, new: 0 });
    const swap = frame(120.001, false, false);
    expect(swap.topBg).toBe(1);
    expect(swap.old).toBeCloseTo(0);
    expect(swap.new).toBeCloseTo(0);
    expect(frame(119, true, false).topBg).toBe(1);
    expect(frame(121, true, false).topBg).toBe(0);
    expect(frame(160, false, false).new).toBeGreaterThan(0);
  });

  it('takes 280 ms, and 150 ms with no slide under reduce motion, whatever the theme asks', () => {
    const themed = { ...DEFAULT_TRANSITION, slidePx: 40, betweenThemes: { swapMs: 200, inEndMs: 400 } };
    expect(moveMs(false)).toBe(280);
    expect(moveMs(true, [themed])).toBe(150);
    expect(transitionFor(themed, true)).toBe(REDUCED_TRANSITION);
    expect(REDUCED_TRANSITION.slidePx).toBe(0);
    expect(REDUCED_TRANSITION.betweenThemes.swapMs).toBe(75);
  });

  it("uses a theme's own transition, long enough for the card to run it", () => {
    const themed = { ...DEFAULT_TRANSITION, betweenThemes: { swapMs: 200, inEndMs: 400 } };
    expect(transitionFor(themed, false)).toBe(themed);
    expect(transitionFor(undefined, false)).toBe(DEFAULT_TRANSITION);
    expect(moveMs(false, [undefined, themed])).toBe(400);
  });
});

describe('the move store', () => {
  const RED = '#200000';
  const BLUE = '#000020';

  it('compares the screen arrived at with the one left', () => {
    const store = createMoveStore();
    store.arrive('home', RED);
    expect(store.get()).toMatchObject({ moving: false, sameColor: false });
    store.arrive('filmy', RED);
    expect(store.get()).toMatchObject({ moving: true, sameColor: true });
    store.arrive('home', RED);
    store.arrive('safar', BLUE);
    expect(store.get()).toMatchObject({ sameColor: false });
  });

  it('takes a colour not yet known as a different one, and remembers it for the next move', () => {
    const store = createMoveStore();
    store.arrive('home', RED);
    store.arrive('adventure', null);
    expect(store.get().sameColor).toBe(false);
    // The word loads: the move under way does not change its mind.
    store.arrive('adventure', RED);
    expect(store.get().sameColor).toBe(false);
    store.arrive('home', RED);
    expect(store.get().sameColor).toBe(true);
  });

  it('starts no move when the screen on show reports itself again', () => {
    const store = createMoveStore();
    store.arrive('home', RED);
    store.arrive('safar', BLUE);
    store.arrive('safar', BLUE);
    expect(store.get()).toMatchObject({ sameColor: false, moving: true });
  });

  it("carries the arriving screen's transition, tells subscribers, and settles", () => {
    const store = createMoveStore();
    const seen = jest.fn();
    const off = store.subscribe(seen);
    const themed = { ...DEFAULT_TRANSITION, slidePx: 24 };
    store.arrive('home', RED);
    store.arrive('safar', BLUE, themed);
    expect(store.get().transition).toBe(themed);
    store.settle();
    store.settle();
    expect(store.get()).toMatchObject({ moving: false, transition: themed });
    expect(seen).toHaveBeenCalledTimes(3);
    off();
    store.arrive('home', RED);
    expect(seen).toHaveBeenCalledTimes(3);
  });
});
