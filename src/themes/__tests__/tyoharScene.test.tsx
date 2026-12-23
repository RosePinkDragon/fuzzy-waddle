/** #223: Tyohar's living stages, and the diyas, fuse and spark that follow the lives. */
/// <reference types="node" />
import { act, render, screen } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';
import Svg from 'react-native-svg';

import type { DangerStage } from '@/game/danger';
import { lifeMarks, type LifeMark } from '@/game/difficulty';
import * as reanimated from '../../../__mocks__/react-native-reanimated';
import { animatedPropsResults, animatedPropsUpdaters, sharedValueSets } from '../../../__mocks__/react-native-reanimated';
import { splitParts } from '../../../scripts/lib/portScenes';

import { MOTION } from '../motion';
import { diyaX } from '../scenes/DiyaRow';
import { fusePoint, fuseSplit, KNOTS, sparkPlace, SPARK_HOME, UNLIT } from '../scenes/tyohar/Fuse';
import { FLAME_LOOPS, MOHALLA_LOOPS } from '../scenes/tyohar/Mohalla';
import { TYOHAR_LOOPS, tyoharGameLabel } from '../scenes/tyohar/TyoharGame';
import { THEMES } from '../themes';

let mockReduced = false;
jest.mock('@/lib/reducedMotion', () => ({
  reducedMotion: { get: () => mockReduced, subscribe: () => () => {} },
}));

const STILL_STAGES = ['calm', 'uneasy', 'danger', 'lastLife'] as const;
type Still = (typeof STILL_STAGES)[number];
const MOCKUPS: Record<Still, string> = { calm: 'TyoharCalm', uneasy: 'TyoharUneasy', danger: 'TyoharDanger', lastLife: 'TyoharLastLife' };
/** The lives each mockup draws, of a run's seven. */
const LIVES: Record<Still, number> = { calm: 6, uneasy: 4, danger: 2, lastLife: 1 };

/** A run's marks with `left` of seven lives. */
const run = (left: number) => lifeMarks('medium', 7 - left, 7);

const scene = (stage: DangerStage, marks: LifeMark[], animate = false) => {
  const Scene = THEMES.tyohar.scenes.Game;
  return (
    <Svg>
      <Scene marks={marks} stage={stage} animate={animate} />
    </Svg>
  );
};

interface Node {
  type: string;
  props: Record<string, unknown>;
  children: (Node | string)[] | null;
}
const nodes = (node: unknown): Node[] => {
  if (!node || typeof node !== 'object') return [];
  const n = node as Node;
  return [n, ...(n.children ?? []).flatMap(nodes)];
};
const SHAPE = /^RNSVG(Path|Rect|Circle|Ellipse|Line)$/;
const shapesIn = (root: unknown) => nodes(root).filter((n) => SHAPE.test(n.type));
const shapes = () => shapesIn(screen.toJSON());
const byId = (id: string) => nodes(screen.toJSON()).find((n) => n.props.testID === id);
const d = (id: string) => byId(id)?.props.d as string | undefined;
const starts = (id: string) => [...(d(id) ?? '').matchAll(/M(-?[\d.]+) /g)].map((m) => Number(m[1]));
/** The spots that have a flame, and those with smoke. */
const flames = () => nodes(screen.toJSON()).flatMap((n) => /^diya-flame-(\d)$/.exec(String(n.props.testID))?.slice(1).map(Number) ?? []);
const mounted = (slot: string) =>
  [...JSON.stringify(screen.toJSON()).matchAll(new RegExp(`"tyohar-${slot}-(\\w+)"`, 'g'))].map((m) => m[1]);

interface Recorded {
  kind: string;
  to?: number;
  duration?: number;
  animation?: Recorded;
}
const animations = () => sharedValueSets.filter((v): v is Recorded => typeof v === 'object');
const clocks = () => animations().flatMap((a) => (a.kind === 'repeat' ? [a.animation!.duration] : []));
const timings = () => animations().filter((a) => a.kind === 'timing');
interface Move {
  matrix: number[];
  opacity: number;
  fillOpacity?: number;
  strokeOpacity?: number;
}
const moves = () => animatedPropsResults as Move[];
const now = () => animatedPropsUpdaters.map((update) => (update as () => Move)());
const IDENTITY = [1, 0, 0, 1, 0, 0];
const isStill = (m: Move) =>
  m.matrix.every((v, i) => v === IDENTITY[i]) && [m.opacity, m.fillOpacity ?? 1, m.strokeOpacity ?? 1].every((v) => v === 1);
const isRigid = ({ matrix: [a, b, c, d2] }: Move) =>
  Math.abs(a * a + b * b - 1) < 1e-9 && Math.abs(c + b) < 1e-9 && Math.abs(d2 - a) < 1e-9;
const hasShift = (dx: number, dy: number) =>
  moves().some(({ matrix: m }) => m[0] === 1 && m[1] === 0 && Math.abs(m[4] - dx) < 1e-9 && Math.abs(m[5] - dy) < 1e-9);
/** Holds every clock started from now at `phase` of its round: the mock keeps the animation itself as the phase. */
const holdAt = (phase: number) => jest.spyOn(reanimated, 'withRepeat').mockReturnValue(phase as never);
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));

const clear = () => {
  sharedValueSets.length = 0;
  animatedPropsResults.length = 0;
  animatedPropsUpdaters.length = 0;
};

beforeEach(() => {
  mockReduced = false;
  clear();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const source = (name: string) => fs.readFileSync(path.resolve(__dirname, `../../../design/source/${name}.dc.html`), 'utf8');
const mockupSvg = (stage: Still) =>
  /<svg[^>]*viewBox="0 0 366 200"[^>]*aria-label="([^"]*)"[^>]*>([\s\S]*?)<\/svg>/.exec(source(MOCKUPS[stage]))!;
const art = (markup: string) => ({
  count: [...markup.matchAll(/<(path|rect|circle|ellipse|line)\b/g)].length,
  paths: [...markup.matchAll(/ d="([^"]*)"/g)].map((m) => m[1]),
});
const MOTION_VALUES = JSON.parse(/<!-- motion values\s*([\s\S]*?)-->/.exec(source('TyoharStageMotion'))![1]);

describe('the Tyohar stages', () => {
  // Path for path and in order, diyas and fuse included. The fireworks are tested in tyoharFireworks.
  it.each(STILL_STAGES)('draws the %s still as the mockup has it', async (stage) => {
    await render(scene(stage, run(LIVES[stage])));
    const parts = splitParts(mockupSvg(stage)[2]).parts as Record<string, string>;
    const { backdrop, fireworks, spark = '', ...front } = parts;
    const own = art(Object.values(front).join(''));
    const lit = art(spark);
    expect(shapes()).toHaveLength(own.count + lit.count);
    expect(shapes().flatMap((n) => n.props.d ?? []).slice(0, own.paths.length)).toEqual(own.paths);
    expect(mounted('hero')).toEqual([stage]);
    expect(THEMES.tyohar.scenes.gameLabelFor!(stage)).toBe(mockupSvg(stage)[1]);
    // The one spark art, moved to where the mockup draws it.
    if (stage === 'calm') return expect(mounted('spark')).toEqual([]);
    const [, cx, cy] = /<circle cx="([\d.]+)" cy="([\d.]+)" r="15"/.exec(spark)!;
    const moved = [...IDENTITY.slice(0, 4), Number(cx) - SPARK_HOME[0], Number(cy) - SPARK_HOME[1]];
    expect(nodes(screen.toJSON()).map((n) => n.props.matrix)).toContainEqual(moved);
  });

  it('draws the still sky and street apart, on the backdrop', async () => {
    const Backdrop = THEMES.tyohar.scenes.Backdrop!;
    await render(
      <Svg>
        <Backdrop />
      </Svg>,
    );
    const { backdrop } = splitParts(mockupSvg('calm')[2]).parts as Record<string, string>;
    expect(shapes().flatMap((n) => n.props.d ?? [])).toEqual(art(backdrop).paths);
    expect(shapes()).toHaveLength(art(backdrop).count);
    expect(moves()).toEqual([]);
  });

  it('has no stage left once the lives are gone, and says what the blast left', async () => {
    await render(scene('out', run(0)));
    for (const slot of ['hero', 'monkey', 'bomb', 'spark']) expect(mounted(slot)).toEqual([]);
    expect(flames()).toEqual([]);
    expect(tyoharGameLabel('out')).toBe(THEMES.tyohar.scenes.labels.lose);
    expect(THEMES.tyohar.scenes.labels.game).toBe(tyoharGameLabel('calm'));
    expect(THEMES.tyohar.scenes.gameKeepTop).toBe(74);
  });

  // One moving part redraws the whole `Svg` every frame on Android.
  it.each(STILL_STAGES)('redraws no more than 95 shapes at %s, nine diyas and all', async (stage) => {
    await render(scene(stage, lifeMarks('easy', 9 - LIVES[stage])));
    expect(shapes().length).toBeGreaterThan(70);
    expect(shapes().length).toBeLessThanOrEqual(95);
  });
});

describe('the Tyohar diyas', () => {
  it.each([
    ['a run', lifeMarks('medium', 2, 7), 5, 2, 0],
    ['an easy challenge', lifeMarks('easy', 0), 9, 0, 0],
    ['a medium challenge', lifeMarks('medium', 3), 4, 3, 2],
    ['a hard challenge', lifeMarks('hard', 0), 5, 0, 4],
  ])('light one for each life left in %s', async (_, marks, lit, used, locked) => {
    await render(scene('calm', marks));
    expect(starts('diya-lit')).toHaveLength(lit);
    expect(flames()).toHaveLength(lit);
    expect(starts('diya-used')).toHaveLength(used);
    expect(starts('diya-locked')).toHaveLength(locked);
    // Locked ones are dim, and only a life lost smokes.
    expect(starts('diya-smoke')).toHaveLength(used);
    if (locked) expect(byId('diya-locked')!.props.fillOpacity).toBe(0.35);
  });

  it('stands seven or nine clear of each other and of the fuse', () => {
    for (const count of [7, 9]) {
      for (let i = 1; i < count; i++) expect(diyaX(i, count) - diyaX(i - 1, count)).toBeGreaterThan(17.2);
      expect(diyaX(count - 1, count) + 8).toBeLessThanOrEqual(180);
    }
  });
});

describe('the fuse and spark', () => {
  it('put the spark where the mockups do for each life', () => {
    for (const [left, at] of Object.entries(MOTION_VALUES.sparkByLives)) expect(KNOTS[UNLIT - Number(left)]).toEqual(at);
  });

  it('lights nothing while calm, even with five lives of a hard challenge', async () => {
    expect(sparkPlace('calm', 5)).toBe(UNLIT);
    await render(scene('calm', lifeMarks('hard', 0)));
    expect(mounted('spark')).toEqual([]);
    expect(d('fuse-burnt')).toBeUndefined();
    expect(d('fuse-unburnt')).toBe(fuseSplit(UNLIT).unburnt);
  });

  it('runs along the curve from knot to knot', () => {
    KNOTS.forEach((knot, k) => expect(fusePoint(k)).toEqual(knot));
    // Half way from four knots to five, on the curve, well off the straight line between them.
    expect(fusePoint(4.5)).toEqual([0.25 * 190 + 0.5 * 188 + 0.25 * 200, 0.25 * 154 + 0.5 * 128 + 0.25 * 124]);
  });

  it('on a lost life that keeps the stage, fades one flame and runs the spark on in 800 ms, the art left alone', async () => {
    jest.useFakeTimers();
    const hook = await render(scene('uneasy', run(5)));
    const all = moves().length;
    clear();
    await hook.rerender(scene('uneasy', run(4), true));
    expect(MOTION.unhurriedStageChangeMs).toBe(800);
    // The flame fades and the spark runs to its next place; nothing else animates.
    expect(timings().map((t) => [t.to, t.duration])).toEqual(
      expect.arrayContaining([
        [0, MOTION.unhurriedStageChangeMs],
        [UNLIT - 4, MOTION.unhurriedStageChangeMs],
      ]),
    );
    expect(timings()).toHaveLength(2);
    expect(clocks()).toEqual([]);
    // It starts from where it was.
    expect(hasShift(KNOTS[1][0] - KNOTS[2][0], KNOTS[1][1] - KNOTS[2][1])).toBe(true);
    expect(flames()).toEqual([2, 3, 4, 5, 6]);
    expect(starts('diya-used')).toHaveLength(3);
    // Only the live parts were worked out again: the monkey, hero and mohalla were not re-rendered.
    expect(moves().length).toBeLessThan(all / 2);
    // The fuse ahead of the spark burns as it gets there.
    expect(d('fuse-unburnt')).toBe(fuseSplit(5).unburnt);
    await wait(MOTION.unhurriedStageChangeMs);
    expect(d('fuse-unburnt')).toBe(fuseSplit(4).unburnt);
    expect(flames()).toEqual([3, 4, 5, 6]);
  });

  it('is simply right on a new word or a resumed run, with nothing replayed', async () => {
    const hook = await render(scene('danger', run(2)));
    expect(timings()).toEqual([]);
    clear();
    await hook.rerender(scene('calm', run(7)));
    expect(timings()).toEqual([]);
    expect(flames()).toHaveLength(7);
    expect(mounted('spark')).toEqual([]);
    expect(d('fuse-burnt')).toBeUndefined();
  });
});

describe('the Tyohar loops', () => {
  interface Values {
    s: string;
    x?: number;
    y?: number;
    r?: number;
    o?: number;
    c?: number;
    l?: number;
    p?: number[] | 'base';
  }
  const loop = ({ s, x, y, r, o, c = 1, l = 0, p }: Values) => ({
    shape: s,
    dx: x,
    dy: y,
    rotate: r,
    opacity: o,
    cycles: c,
    offset: l,
    pivot: p === 'base' ? undefined : p,
  });
  const whole = (loops: object) =>
    Object.fromEntries(
      Object.entries(loops).map(([name, v]) => [name, { cycles: 1, offset: 0, ...(v as object) }]),
    );

  it.each(STILL_STAGES)('are the approved amounts and round at %s', (stage) => {
    const { T, ...parts } = MOTION_VALUES.loops[stage === 'lastLife' ? 'last' : stage];
    // The spark turns about its own middle. The app draws it at one place and moves it, so that is its pivot.
    for (const name of ['sparkA', 'sparkB']) if (parts[name]) parts[name] = { ...parts[name], p: [...SPARK_HOME] };
    expect(TYOHAR_LOOPS[stage].periodMs).toBe(T);
    expect(whole(TYOHAR_LOOPS[stage].parts)).toEqual(Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, loop(v as Values)])));
  });

  it('are the approved amounts in the mohalla', () => {
    const { flame0, flame1, flame2, ...parts } = MOTION_VALUES.mohalla;
    expect(MOTION.mohallaLoopMs).toBe(MOTION_VALUES.mohallaMs);
    expect(whole(MOHALLA_LOOPS)).toEqual(Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, loop(v as Values)])));
    expect(whole({ ...FLAME_LOOPS })).toEqual({ 0: loop(flame0), 1: loop(flame1), 2: loop(flame2) });
  });

  it('cover every part the art marks to move, bar the tie and the spark, which the app places itself', () => {
    const dir = path.resolve(__dirname, '../scenes/ported');
    const files = fs.readdirSync(dir).filter((f) => /^Tyohar(Calm|Uneasy|Danger|LastLife)/.test(f));
    const marked = new Set([...files.map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('').matchAll(/<Move name="(\w+)">/g)].map((m) => m[1]));
    const looped = new Set([MOHALLA_LOOPS, ...STILL_STAGES.map((s) => TYOHAR_LOOPS[s].parts)].flatMap(Object.keys));
    // The diyas are drawn live, so their smoke isn't in the ported art.
    expect([...looped, 'tie', 'spark'].sort()).toEqual([...marked, 'wisp'].sort());
  });

  it.each(STILL_STAGES)('run on the %s clock and the mohalla clock, and only shift, turn and fade', async (stage) => {
    await render(scene(stage, run(LIVES[stage])));
    expect(clocks().sort()).toEqual([TYOHAR_LOOPS[stage].periodMs, MOTION.mohallaLoopMs].sort());
    for (const phase of [0.11, 0.4, 0.73]) {
      await screen.unmount();
      clear();
      holdAt(phase);
      await render(scene(stage, run(LIVES[stage])));
      const all = now();
      expect(all.filter((m) => !isStill(m)).length).toBeGreaterThan(15);
      expect(all.filter((m) => !isRigid(m))).toEqual([]);
    }
  });

  it('keep the mohalla clock running through every stage change', async () => {
    jest.useFakeTimers();
    const hook = await render(scene('calm', run(7)));
    clear();
    for (const stage of ['uneasy', 'danger', 'lastLife', 'danger', 'calm'] as const) {
      await hook.rerender(scene(stage, run(stage === 'calm' ? 7 : LIVES[stage]), true));
      await wait(MOTION.unhurriedLastLifeChangeMs);
      expect(mounted('hero')).toEqual([stage]);
    }
    expect(clocks().length).toBeGreaterThan(0);
    expect(clocks()).not.toContain(MOTION.mohallaLoopMs);
  });

  it.each([
    ['calm', 'uneasy', 800],
    ['uneasy', 'danger', 800],
    ['danger', 'lastLife', 900],
    ['danger', 'uneasy', 360],
  ] as const)('change from %s to %s in %i ms (#236)', async (from, to, ms) => {
    jest.useFakeTimers();
    const hook = await render(scene(from, run(LIVES[from])));
    await hook.rerender(scene(to, run(LIVES[to]), true));
    await wait(ms - 1);
    expect(mounted('hero')).toEqual(expect.arrayContaining([from, to]));
    await wait(1);
    expect(mounted('hero')).toEqual([to]);
  });

  it('send the monkey running to the fuse as it is lit', async () => {
    jest.useFakeTimers();
    holdAt(0);
    const hook = await render(scene('calm', run(6)));
    clear();
    await hook.rerender(scene('uneasy', run(5), true));
    expect(mounted('monkey')).toEqual(['calm', 'uneasy']);
    // Arriving from beside the bomb.
    expect(hasShift(288 - 42, 0)).toBe(true);
    await wait(MOTION.unhurriedStageChangeMs);
    expect(mounted('monkey')).toEqual(['uneasy']);
  });

  it('are stills under reduce motion, and every change a 150 ms fade', async () => {
    mockReduced = true;
    jest.useFakeTimers();
    holdAt(0.25);
    const hook = await render(scene('calm', run(7)));
    expect(clocks()).toEqual([]);
    expect(now().filter((m) => !isStill(m))).toEqual([]);
    for (const [stage, left] of [
      ['uneasy', 5],
      ['uneasy', 4],
      ['danger', 3],
      ['lastLife', 1],
    ] as const) {
      clear();
      await hook.rerender(scene(stage, run(left), true));
      expect(clocks()).toEqual([]);
      expect(timings().length).toBeGreaterThan(0);
      expect(new Set(timings().map((t) => t.duration))).toEqual(new Set([MOTION.reducedFadeMs]));
      // Nothing travels.
      for (const move of moves()) expect(move.matrix).toEqual(IDENTITY);
      await wait(MOTION.reducedFadeMs);
    }
  });
});
