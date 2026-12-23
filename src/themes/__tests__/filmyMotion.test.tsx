/** #189: the Filmy stage loops, the stage changes between them and the fail beat. #192: the living sky. */
/// <reference types="node" />
import { act, render, screen } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';
import Svg from 'react-native-svg';

import type { DangerStage } from '@/game/danger';
import { lifeMarks } from '@/game/difficulty';
import * as reanimated from '../../../__mocks__/react-native-reanimated';
import { animatedPropsResults, animatedPropsUpdaters, cancelled, sharedValueSets } from '../../../__mocks__/react-native-reanimated';

import { FILMY_CROC_PACE, MOTION } from '../motion';
import { FAIL_FRAMES } from '../scenes/filmy/FilmyFail';
import { FILMY_LOOPS } from '../scenes/filmy/FilmyGame';
import { SKY_LOOPS } from '../scenes/filmy/FilmySky';
import { frameAt } from '../scenes/hero/frames';
import { loopAt, matrixOf, Moving, phaseOf } from '../scenes/hero/motion';
import { THEMES } from '../themes';

let mockReduced = false;
const mockListeners = new Set<() => void>();
const mockGet = jest.fn(() => mockReduced);
jest.mock('@/lib/reducedMotion', () => ({
  reducedMotion: {
    get: () => mockGet(),
    subscribe: (listener: () => void) => {
      mockListeners.add(listener);
      return () => mockListeners.delete(listener);
    },
  },
}));

const scene = (stage: DangerStage, animate = false, livesLost = 0) => {
  const Scene = THEMES.filmy.scenes.Game;
  return (
    <Svg>
      <Scene marks={lifeMarks('medium', livesLost)} stage={stage} animate={animate} />
    </Svg>
  );
};

interface Recorded {
  kind: string;
  to?: number;
  ms?: number;
  duration?: number;
  reps?: number;
  animation?: Recorded;
}
const animations = () => sharedValueSets.filter((v): v is Recorded => typeof v === 'object');
/** The clocks started. */
const clocks = () => animations().flatMap((a) => (a.kind === 'repeat' ? [{ period: a.animation!.duration, reps: a.reps }] : []));
/** The stage's, and the sky's (#192): the only one with its period. */
const loops = () => clocks().filter((c) => c.period !== MOTION.skyLoopMs);
const skyClocks = () => clocks().filter((c) => c.period === MOTION.skyLoopMs);
/** The durations of the layers' and the loop amplitude's fades. */
const fades = () => animations().flatMap((a) => (a.kind === 'timing' ? [a.duration] : []));
const moves = () => animatedPropsResults as { matrix: number[]; opacity: number; fillOpacity?: number; strokeOpacity?: number }[];
const tree = () => JSON.stringify(screen.toJSON());
const mounted = () => [...tree().matchAll(/"filmy-hero-(\w+)"/g)].map((m) => m[1]);
const failParts = () => [...tree().matchAll(/"filmy-fail-(\w+-\w+)"/g)].map((m) => m[1]);
const clear = () => {
  sharedValueSets.length = 0;
  animatedPropsResults.length = 0;
  cancelled.length = 0;
};
const setReduced = (on: boolean) =>
  act(async () => {
    mockReduced = on;
    mockListeners.forEach((listener) => listener());
  });

beforeEach(() => {
  mockReduced = false;
  mockGet.mockClear();
  clear();
});
afterEach(() => {
  jest.useRealTimers();
});

/** The ported Filmy art, as written. */
const portedFilmy = () => {
  const dir = path.resolve(__dirname, '../scenes/ported');
  return fs.readdirSync(dir).filter((f) => f.startsWith('Filmy')).map((f) => fs.readFileSync(path.join(dir, f), 'utf8'));
};

const IDENTITY = [1, 0, 0, 1, 0, 0];
const round = (beatMs: number) => beatMs * FILMY_CROC_PACE.stage;
const PERIODS = [
  ['calm', round(MOTION.calmLoopMs)],
  ['uneasy', round(MOTION.uneasyLoopMs)],
  ['danger', round(MOTION.dangerLoopMs)],
  ['lastLife', round(MOTION.lastLifeLoopMs)],
] as const;

describe('the Filmy stage loops', () => {
  it.each(PERIODS)('starts the stage clock and the sky clock at %s, from the still', async (stage, period) => {
    await render(scene(stage));
    expect(loops()).toEqual([{ period, reps: -1 }]);
    expect(skyClocks()).toEqual([{ period: MOTION.skyLoopMs, reps: -1 }]);
    expect(fades()).toEqual([]);
    expect(moves().length).toBeGreaterThan(0);
    for (const move of moves()) {
      expect(move).toMatchObject({ matrix: IDENTITY, opacity: 1 });
      expect([move.fillOpacity ?? 1, move.strokeOpacity ?? 1]).toEqual([1, 1]);
    }
  });

  it('is left alone, not even re-rendered, by a guess that keeps the stage', async () => {
    const hook = await render(scene('uneasy', false, 3));
    clear();
    mockGet.mockClear();
    await hook.rerender(scene('uneasy', false, 4));
    expect(sharedValueSets).toEqual([]);
    expect(mockGet).not.toHaveBeenCalled();
  });

  it('cancels both clocks and their amplitudes on leaving the screen', async () => {
    const hook = await render(scene('calm'));
    await hook.unmount();
    expect(cancelled).toHaveLength(4);
  });

  it('fades the old loop out over a change, and only then puts the clock back to rest', async () => {
    jest.useFakeTimers();
    const hook = await render(scene('danger'));
    clear();
    await hook.rerender(scene('lastLife', true));
    // No bare 0 yet: that would snap every moving part from mid-cycle to its still.
    expect(sharedValueSets).not.toContain(0);
    expect(cancelled).toEqual([]);
    expect(animations()).toContainEqual(expect.objectContaining({ to: 0, duration: MOTION.lastLifeChangeMs }));
    expect(loops()).toEqual([]);
    await act(async () => jest.advanceTimersByTime(MOTION.lastLifeChangeMs));
    expect(sharedValueSets).toContain(0);
    expect(loops()).toEqual([{ period: round(MOTION.lastLifeLoopMs), reps: -1 }]);
  });

  it('subscribes only looping parts to the clock, so still ones are not redrawn every frame', async () => {
    const value = () => ({ get: () => 0, set: () => {} }) as never;
    const clock = { phase: value(), amplitude: value() };
    const reads = async (loop?: Parameters<typeof Moving>[0]['loop']) => {
      animatedPropsUpdaters.length = 0;
      await render(
        <Svg>
          <Moving loop={loop} clock={clock}>
            {null}
          </Moving>
        </Svg>,
      );
      const closure: unknown[] = Object.values((animatedPropsUpdaters[0] as { __closure: object }).__closure);
      return [clock, clock.phase, clock.amplitude].filter((v) => closure.includes(v)).length;
    };
    expect(await reads()).toBe(0);
    expect(await reads({ shape: 'swing', rotate: 4 })).toBe(2);
  });

  it('has no loop under reduce motion, and drops a running one when it is switched on', async () => {
    mockReduced = true;
    const hook = await render(scene('danger'));
    expect(loops()).toEqual([]);
    await setReduced(false);
    expect(loops()).toHaveLength(1);
    clear();
    await setReduced(true);
    // Both clocks and their amplitudes.
    expect(cancelled).toHaveLength(4);
    expect(clocks()).toEqual([]);
    expect(sharedValueSets).toContain(0);
    await hook.unmount();
  });

  it('gives every part its still under reduce motion, offset ones too, on the first render and mid-loop', async () => {
    // What each mounted part's worklet works out now, from the clocks as they stand.
    const now = () => animatedPropsUpdaters.map((update) => (update as () => ReturnType<typeof moves>[number])());
    const isStill = (move: ReturnType<typeof moves>[number]) =>
      move.matrix.every((v, i) => v === IDENTITY[i]) && [move.opacity, move.fillOpacity ?? 1, move.strokeOpacity ?? 1].every((v) => v === 1);

    mockReduced = true;
    await render(scene('calm'));
    expect(moves().length).toBeGreaterThan(0);
    expect(moves().filter((m) => !isStill(m))).toEqual([]);

    // The mock keeps the animation itself as the phase: hold the clocks at the start of a round instead.
    const round = jest.spyOn(reanimated, 'withRepeat').mockReturnValue(0 as never);
    animatedPropsUpdaters.length = 0;
    await setReduced(false);
    expect(now().filter((m) => !isStill(m)).length).toBeGreaterThan(0);
    await setReduced(true);
    expect(now().filter((m) => !isStill(m))).toEqual([]);
    round.mockRestore();
  });

  it('keeps one sky clock through stage changes, Undo and the fail beat', async () => {
    jest.useFakeTimers();
    const hook = await render(scene('calm'));
    clear();
    for (const stage of ['uneasy', 'danger', 'lastLife', 'danger', 'lastLife', 'out'] as const) {
      await hook.rerender(scene(stage, true));
      await act(async () => jest.advanceTimersByTime(MOTION.lastLifeChangeMs));
    }
    expect(skyClocks()).toEqual([]);
    expect(loops().length).toBeGreaterThan(0);
  });

  it('keeps the sky still behind a run that was already lost', async () => {
    await render(scene('out'));
    expect(clocks()).toEqual([]);
    expect(moves().length).toBeGreaterThan(0);
    for (const move of moves()) expect(move.fillOpacity ?? 1).toBe(1);
  });

  it('twinkles gently and out of step: whole cycles of a second or more, never gone', () => {
    for (const [name, loop] of Object.entries(SKY_LOOPS)) {
      const { cycles = 1 } = loop;
      expect(Number.isInteger(cycles)).toBe(true);
      expect(MOTION.skyLoopMs / cycles).toBeGreaterThanOrEqual(1000);
      expect(loop.shape).not.toBe('blink');
      if (name !== 'water') expect(1 + loop.opacity!).toBeGreaterThanOrEqual(0.3);
    }
    const starts = ['starsA', 'starsB', 'twinkle1', 'twinkle2', 'twinkle3'].map((n) => SKY_LOOPS[n].offset ?? 0);
    expect(new Set(starts).size).toBe(starts.length);
  });

  it('has a loop for every part the art marks to move, and no other', () => {
    const marked = new Set<string>();
    for (const content of portedFilmy()) {
      for (const [, name] of content.matchAll(/<Move name="(\w+)">/g)) marked.add(name);
    }
    const driven = new Set([...Object.keys(SKY_LOOPS), ...Object.values(FILMY_LOOPS).flatMap((l) => Object.keys(l.parts))]);
    driven.delete('body');
    expect([...marked].sort()).toEqual([...driven].sort());
  });

  it('starts and ends every part at its still, and keeps to the approved amplitudes', () => {
    for (const { parts } of Object.values(FILMY_LOOPS)) {
      for (const loop of Object.values(parts)) expect(loopAt(loop.shape, 0)).toBe(0);
    }
    expect(loopAt('swing', 0.25)).toBeCloseTo(1);
    expect(loopAt('swing', 0.75)).toBeCloseTo(-1);
    expect(loopAt('breathe', 0.5)).toBeCloseTo(1);
    expect(FILMY_LOOPS.danger.parts.jaw.rotate).toBe(-6);
    expect(FILMY_LOOPS.lastLife.parts.sparks.opacity).toBe(-0.3);
  });

  it('shuts a blink for about 4% of its cycle, open at both ends', () => {
    const shut = Array.from({ length: 1000 }, (_, i) => loopAt('blink', i / 1000)).filter((v) => v === 1);
    expect(shut.length).toBeGreaterThanOrEqual(38);
    expect(shut.length).toBeLessThanOrEqual(40);
    expect([loopAt('blink', 0), loopAt('blink', 0.5), loopAt('blink', 0.999)]).toEqual([0, 1, 0]);
  });

  it('gives a part its own cycles and offset within a round, and wraps without a jump', () => {
    const loop = { shape: 'swing', cycles: 3, offset: 0.45 } as const;
    expect(phaseOf(loop, 0)).toBeCloseTo(0.45);
    expect(phaseOf(loop, 0.5)).toBeCloseTo(0.95);
    expect(phaseOf(loop, 1)).toBeCloseTo(0.45);
    expect(phaseOf({ shape: 'swing' }, 0.25)).toBe(0.25);
  });

  it('fades fills and strokes, never the group, which Android would draw through a bitmap', async () => {
    const value = (v: number) => ({ get: () => v, set: () => {} }) as never;
    await render(
      <Svg>
        <Moving loop={{ shape: 'breathe', opacity: -0.6, offset: 0.5 }} clock={{ phase: value(0), amplitude: value(1) }} testID="faded">
          {null}
        </Moving>
      </Svg>,
    );
    expect(moves()).toEqual([{ matrix: IDENTITY, opacity: 1, fillOpacity: 0.4, strokeOpacity: 0.4 }]);
    // The native group only hands these to its children when it is rendered with them.
    expect(tree()).toMatch(/"propList":\["fillOpacity","strokeOpacity"\]/);
  });

  it('makes whole cycles in a round, none shorter than a second', () => {
    for (const { periodMs, parts } of Object.values(FILMY_LOOPS)) {
      for (const { cycles = 1 } of Object.values(parts)) {
        expect(Number.isInteger(cycles)).toBe(true);
        expect(periodMs / cycles).toBeGreaterThanOrEqual(1000);
      }
    }
  });

  /** How long one cycle of each looping part takes, in ms. */
  const cycleMs = () =>
    Object.fromEntries(
      Object.entries(FILMY_LOOPS).map(([stage, { periodMs, parts }]) => [
        stage,
        Object.fromEntries(Object.entries(parts).map(([name, { cycles = 1 }]) => [name, periodMs / cycles])),
      ]),
    );

  it('gives the crocodile loops 1.6 times as long, and leaves every other part its own time', () => {
    expect(cycleMs()).toEqual({
      // croc and bob were 9600 and 3200; prowl 2000; jaw and lunge 1400; rearing bob 1200 (#200).
      calm: { body: 3200, legs: 3200, scarf: 3200, eyes: 3200, lids: 4800, bubbles: 3200, shallows: 4800, croc: 15360, bob: 5120 },
      uneasy: { scarf: 2000, body: 2000, ripple: 2000, croc: 3200 },
      danger: { scarf: 1400, legA: 1400, legB: 1400, jaw: 2240, croc: 2240 },
      lastLife: { scarf: 1200, arm: 1200, sparks: 1200, croc: 1920 },
    });
  });

  it('never gives a calmer stage a faster crocodile loop than a later one', () => {
    const { calm, uneasy, danger, lastLife } = cycleMs();
    const times = [calm, uneasy, danger, lastLife].map((parts) => parts.croc);
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });

  it('keeps calm calmer than uneasy: a slower sway and a slower crocodile', () => {
    // The top speed of a swing, per millisecond.
    const peak = (stage: 'calm' | 'uneasy', part: string, amount: 'dx' | 'rotate') => {
      const { periodMs, parts } = FILMY_LOOPS[stage];
      const loop = parts[part];
      return (Math.abs(loop[amount]!) * 2 * Math.PI * (loop.cycles ?? 1)) / periodMs;
    };
    expect(peak('calm', 'body', 'rotate')).toBeLessThan(peak('uneasy', 'body', 'rotate'));
    expect(peak('calm', 'croc', 'dx')).toBeLessThan(peak('uneasy', 'croc', 'dx'));
  });

  it('turns a part about its pivot, which stays put', () => {
    expect(matrixOf(0, 0, 0, 1, [190, 80])).toEqual(IDENTITY);
    const [a, b, c, d, e, f] = matrixOf(0, 0, 8, 1.5, [193, 124]);
    expect(a * 193 + c * 124 + e).toBeCloseTo(193);
    expect(b * 193 + d * 124 + f).toBeCloseTo(124);
  });
});

describe('a Filmy stage change', () => {
  const CHANGES: [DangerStage, DangerStage, number][] = [
    ['calm', 'uneasy', MOTION.stageChangeMs],
    ['uneasy', 'danger', MOTION.stageChangeMs],
    ['danger', 'lastLife', MOTION.lastLifeChangeMs],
    ['calm', 'lastLife', MOTION.lastLifeChangeMs],
    ['lastLife', 'danger', MOTION.reliefMs],
    ['uneasy', 'calm', MOTION.reliefMs],
  ];

  it.each(CHANGES)('goes from %s to %s in %i ms, then starts the new loop', async (from, to, ms) => {
    jest.useFakeTimers();
    const hook = await render(scene(from));
    clear();
    await hook.rerender(scene(to, true));
    expect(mounted()).toEqual([from, to]);
    expect(new Set(fades())).toEqual(new Set([ms]));
    expect(loops()).toEqual([]);
    await act(async () => jest.advanceTimersByTime(ms));
    expect(mounted()).toEqual([to]);
    // Dropping the outgoing stage does not restart the loop.
    expect(loops()).toHaveLength(1);
  });

  it('draws nothing of its own in the sky until the last life tints it', async () => {
    const skies = () => [...tree().matchAll(/"filmy-sky-(\w+)"/g)].map((m) => m[1]);
    const hook = await render(scene('calm'));
    await hook.rerender(scene('uneasy', true));
    expect(skies()).toEqual([]);
    await hook.rerender(scene('lastLife', true));
    expect(skies()).toEqual(['lastLife']);
  });

  it('slides the crocodile in and drops the hero to his fingertips', async () => {
    // The mock keeps the animation itself as the phase: hold the clock at the start of a round instead.
    const round = jest.spyOn(reanimated, 'withRepeat').mockReturnValue(0 as never);
    const hook = await render(scene('uneasy'));
    clear();
    await hook.rerender(scene('danger', true));
    const matrices = moves().map((m) => m.matrix);
    expect(matrices).toContainEqual([1, 0, 0, 1, 52, 0]);
    expect(matrices).toContainEqual([1, 0, 0, 1, 0, -5]);
    round.mockRestore();
  });

  // Only a scene that asks for it (Khana, #248) has a step back that only fades.
  it('slides the crocodile back again when lives return', async () => {
    const round = jest.spyOn(reanimated, 'withRepeat').mockReturnValue(0 as never);
    const hook = await render(scene('lastLife'));
    clear();
    await hook.rerender(scene('danger', true));
    // It starts where the last life had it: 10 units nearer, reared by 16 degrees.
    const want = matrixOf(-10, 1, 16, 1, [210, 153]);
    expect(moves().some((m) => m.matrix.every((v, i) => Math.abs(v - want[i]) < 1e-9))).toBe(true);
    round.mockRestore();
  });

  it('never keeps more than the current and outgoing poses, even mid-change', async () => {
    jest.useFakeTimers();
    const hook = await render(scene('calm'));
    await hook.rerender(scene('uneasy', true));
    await hook.rerender(scene('danger', true));
    expect(mounted()).toEqual(['uneasy', 'danger']);
    // Lives won back before the change ends.
    await hook.rerender(scene('uneasy', true));
    expect(mounted()).toEqual(['danger', 'uneasy']);
    await act(async () => jest.advanceTimersByTime(MOTION.reliefMs));
    expect(mounted()).toEqual(['uneasy']);
  });

  it('snaps when it may not animate', async () => {
    const hook = await render(scene('danger'));
    clear();
    await hook.rerender(scene('calm'));
    expect(mounted()).toEqual(['calm']);
    expect(fades()).toEqual([]);
    expect(loops()).toHaveLength(1);
  });

  it('is a short plain fade under reduce motion', async () => {
    mockReduced = true;
    const hook = await render(scene('uneasy'));
    clear();
    await hook.rerender(scene('danger', true));
    expect(new Set(fades())).toEqual(new Set([MOTION.reducedFadeMs]));
    for (const move of moves()) expect(move.matrix).toEqual(IDENTITY);
    expect(loops()).toEqual([]);
  });
});

describe('the Filmy fail beat', () => {
  const EVERY_PART = [
    'crocodile-slip', 'crocodile-fall', 'crocodile-splash', 'crocodile-gulp', 'crocodile-gone',
    'effects-slip', 'effects-fall', 'effects-splash', 'effects-gulp', 'effects-gone',
    'hero-slip', 'hero-fall',
  ];

  it('plays every frame on one clock when the last life goes', async () => {
    const hook = await render(scene('lastLife'));
    clear();
    await hook.rerender(scene('out', true));
    expect(failParts()).toEqual(EVERY_PART);
    expect(animations()).toEqual([expect.objectContaining({ kind: 'timing', to: 1, duration: MOTION.failBeatMs })]);
    // The last-life clock and its amplitude stop. The sky's runs on until the flop screen takes over, and
    // then so does the beat.
    expect(cancelled).toHaveLength(2);
    await hook.unmount();
    expect(cancelled).toHaveLength(5);
  });

  it('holds the slip, then fades to the last frame, under reduce motion', async () => {
    mockReduced = true;
    await render(scene('out', true));
    expect(failParts()).toEqual(['crocodile-slip', 'crocodile-gone', 'effects-slip', 'effects-gone', 'hero-slip']);
    const [beat] = animations();
    expect(beat).toMatchObject({ kind: 'delay', ms: MOTION.failHoldReducedMs, animation: { duration: MOTION.reducedFadeMs } });
  });

  it('shows a run that was already lost as the last frame, still', async () => {
    await render(scene('out'));
    expect(failParts()).toEqual([]);
    expect(animations()).toEqual([]);
    // The floating scarf, and no hero.
    expect(tree()).toContain('M160 154');
    expect(tree()).not.toContain('M111 54');
  });

  it('shows exactly one frame at any moment, in order, and ends on the last', () => {
    const shownAt = (ms: number) => FAIL_FRAMES.filter((f) => frameAt(ms / MOTION.failBeatMs, f.from, f.to, undefined).opacity === 1).map((f) => f.frame);
    // Each side of the cuts at 220, 590, 830 and 1050 ms (design/source/SlowerScenes.md, #239).
    expect([0, 219, 221, 589, 591, 829, 831, 1049, 1051, 1200].flatMap(shownAt)).toEqual([
      'slip', 'slip', 'fall', 'fall', 'splash', 'splash', 'gulp', 'gulp', 'gone', 'gone',
    ]);
  });

  it('speeds the fall up', () => {
    const drop = (t: number) => frameAt(t, 0, 1, [0, 100]).dy;
    expect([drop(0), drop(0.5), drop(1)]).toEqual([0, 25, 100]);
  });

  it('crossfades, without moving, under reduce motion', () => {
    expect(frameAt(0.25, 0, 0.2, [-6, 0], 'out')).toEqual({ opacity: 0.75, dy: 0 });
    expect(frameAt(0.25, 0.8, 2, undefined, 'in')).toEqual({ opacity: 0.25, dy: 0 });
  });

  it.each([
    ['', false, 9],
    [' under reduce motion', true, 2],
  ])('hides a frame through its fills and strokes, never its group%s', async (_name, reduced, hidden) => {
    mockReduced = reduced;
    await render(scene('out', true));
    // At the start: the slip shows, and every other frame is hidden.
    expect(moves().filter((m) => m.opacity !== 1)).toEqual([]);
    expect(moves().filter((m) => m.fillOpacity === 0 && m.strokeOpacity === 0)).toHaveLength(hidden);

    type Node = { props: { testID?: string; propList?: string[] }; children: Node[] | null };
    const all = (node: Node): Node[] => [node, ...(node.children ?? []).flatMap(all)];
    const frames = all(screen.toJSON() as unknown as Node).filter((n) => n.props.testID?.startsWith('filmy-fail-'));
    expect(frames).toHaveLength(failParts().length);
    for (const frame of frames) {
      // A native group only hands these to its shapes when it is rendered with them.
      expect(frame.props.propList).toEqual(expect.arrayContaining(['fillOpacity', 'strokeOpacity']));
      // A shape or group with its own would show through a hidden frame.
      const own = all(frame).slice(1).filter((n) => 'fillOpacity' in n.props || 'strokeOpacity' in n.props);
      expect(own).toEqual([]);
    }
  });

  it('has no writing in any frame', async () => {
    await render(scene('out', true));
    expect(tree()).not.toMatch(/RNSVG(Text|TSpan)/);
  });
});
