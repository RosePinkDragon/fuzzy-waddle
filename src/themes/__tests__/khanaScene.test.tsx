/** #248: Khana's living cooker stages, the kitchen clock behind them, and the SEETI sign. */
/// <reference types="node" />
import { act, render, screen } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';
import Svg from 'react-native-svg';

import { word } from '@/game/__tests__/helpers';
import type { DangerStage } from '@/game/danger';
import { lifeMarks } from '@/game/difficulty';
import { beginWord, startRun, type RunState } from '@/game/run';
import { currentRules } from '@/game/runSnapshot';
import { GameView } from '@/screens/GameView';
import * as reanimated from '../../../__mocks__/react-native-reanimated';
import { animatedPropsResults, animatedPropsUpdaters, cancelled, sharedValueSets } from '../../../__mocks__/react-native-reanimated';
import { splitParts } from '../../../scripts/lib/portScenes';

import { MOTION } from '../motion';
import { matrixOf, type Loop } from '../scenes/hero/motion';
import { KHANA_KITCHEN_LOOPS, KHANA_LOOPS } from '../scenes/khana/KhanaGame';
import { THEMES } from '../themes';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.setTimeout(30000);
let mockReduced = false;
jest.mock('@/lib/reducedMotion', () => ({
  reducedMotion: { get: () => mockReduced, subscribe: () => () => {} },
}));

const STAGES = ['calm', 'uneasy', 'danger', 'lastLife'] as const;
type Still = (typeof STAGES)[number];
const MOCKUPS: Record<Still, string> = { calm: 'KhanaCalm', uneasy: 'KhanaUneasy', danger: 'KhanaDanger', lastLife: 'KhanaLastLife' };

const scene = (stage: DangerStage, animate = false, livesLost = 0) => {
  const Scene = THEMES.khana.scenes.Game;
  return (
    <Svg>
      <Scene marks={lifeMarks('medium', livesLost)} stage={stage} animate={animate} />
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
const shapes = () => nodes(screen.toJSON()).filter((n) => SHAPE.test(n.type));
const paths = () => shapes().flatMap((n) => (typeof n.props.d === 'string' ? [n.props.d] : []));
/** The stages whose layer is mounted for a slot, bottom first. */
const mounted = (slot: string) =>
  [...JSON.stringify(screen.toJSON()).matchAll(new RegExp(`"khana-${slot}-(\\w+)"`, 'g'))].map((m) => m[1]);

interface Recorded {
  kind: string;
  duration?: number;
  animation?: Recorded;
}
const animations = () => sharedValueSets.filter((v): v is Recorded => typeof v === 'object');
/** The rounds of the clocks started. */
const clocks = () => animations().flatMap((a) => (a.kind === 'repeat' ? [a.animation!.duration] : []));
const fades = () => animations().flatMap((a) => (a.kind === 'timing' ? [a.duration] : []));
interface Move {
  matrix: number[];
  opacity: number;
  fillOpacity?: number;
  strokeOpacity?: number;
}
const moves = () => animatedPropsResults as Move[];
/** What every part's worklet works out now, from the clocks as they stand. */
const now = () => animatedPropsUpdaters.map((update) => (update as () => Move)());
const IDENTITY = [1, 0, 0, 1, 0, 0];
const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9);
const isStill = (m: Move) => near(m.matrix, IDENTITY) && [m.opacity, m.fillOpacity ?? 1, m.strokeOpacity ?? 1].every((v) => v === 1);
/** A turn and a shift only: both axes keep their length and stay square to each other. */
const isRigid = ({ matrix: [a, b, c, d] }: Move) =>
  Math.abs(a * a + b * b - 1) < 1e-9 && Math.abs(c - -b) < 1e-9 && Math.abs(d - a) < 1e-9;
/** Holds every clock started from now at `phase` of its round: the mock keeps the animation itself as the phase. */
const holdAt = (phase: number) => jest.spyOn(reanimated, 'withRepeat').mockReturnValue(phase as never);
/** Every fade half way in and wholly out, which also stills the loops that are dying down. */
const holdFades = () => jest.spyOn(reanimated, 'withTiming').mockImplementation(((to: number) => (to === 0 ? 0 : 0.5)) as never);

const clear = () => {
  sharedValueSets.length = 0;
  animatedPropsResults.length = 0;
  animatedPropsUpdaters.length = 0;
  cancelled.length = 0;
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
const parts = (stage: Still) => splitParts(mockupSvg(stage)[2]).parts as Record<string, string>;

interface MotionValue {
  s?: Loop['shape'];
  x?: number;
  y?: number;
  r?: number;
  o?: number;
  c?: number;
  l?: number;
  p?: [number, number] | 'base';
}
/** The values at the end of `KhanaStageMotion`. */
const SHEET = JSON.parse(/<!-- motion values\n([\s\S]*?)\n-->/.exec(source('KhanaStageMotion'))![1]) as {
  gameKeepTop: number;
  kitchenMs: number;
  kitchen: Record<string, MotionValue>;
  loops: Record<'calm' | 'uneasy' | 'danger' | 'last', Record<string, MotionValue> & { T: number }>;
  changes: Record<'uneasy' | 'danger' | 'last', Record<string, MotionValue> & { ms: number }>;
};
const SHEET_NAME = { calm: 'calm', uneasy: 'uneasy', danger: 'danger', lastLife: 'last' } as const;
/** The sheet's "base" is the middle of the flames' foot. */
const pivot = (p: MotionValue['p']) => (p === 'base' ? [279, 144] : (p ?? null));

const fromSheet = ({ s, x = 0, y = 0, r = 0, o = 0, c = 1, l = 0, p }: MotionValue) => [s, x, y, r, o, c, l, pivot(p)];
const built = ({ shape, dx = 0, dy = 0, rotate = 0, opacity = 0, cycles = 1, offset = 0, pivot: p }: Loop) => [
  shape, dx, dy, rotate, opacity, cycles, offset, p ?? null,
];
const table = <T,>(entries: Readonly<Record<string, T>>, read: (value: T) => unknown) =>
  Object.fromEntries(Object.entries(entries).map(([name, value]) => [name, read(value)]));

describe('the Khana stages', () => {
  // Path for path and in order: nothing lost, doubled or drawn under what it covers, and no backdrop redrawn.
  it.each(STAGES)('draws the %s still in front of the backdrop, as the mockup has it', async (stage) => {
    await render(scene(stage));
    const { backdrop, ...front } = parts(stage);
    const markup = Object.values(front).join('');
    expect(backdrop).toBeTruthy();
    expect(shapes()).toHaveLength([...markup.matchAll(/<(path|rect|circle|ellipse|line)\b/g)].length);
    expect(paths()).toEqual([...markup.matchAll(/ d="([^"]*)"/g)].map((m) => m[1]));
    expect(mounted('hero')).toEqual([stage]);
    expect(THEMES.khana.scenes.gameLabelFor!(stage)).toBe(mockupSvg(stage)[1]);
  });

  // Only one of each pair is ported, so the two must stay the same picture.
  it.each([
    ['thali', 'calm', 'uneasy'],
    ['flames', 'calm', 'uneasy'],
    ['effects', 'danger', 'lastLife'],
    ['backdrop', 'calm', 'uneasy'],
    ['backdrop', 'calm', 'danger'],
    ['backdrop', 'calm', 'lastLife'],
    ['kitchen', 'calm', 'uneasy'],
    ['kitchen', 'calm', 'danger'],
    ['kitchen', 'calm', 'lastLife'],
  ] as const)('has the same %s in the %s and %s mockups', (part, a, b) => {
    expect(parts(a)[part]).toBe(parts(b)[part]);
  });

  it('draws the still kitchen apart, on the backdrop', async () => {
    const Backdrop = THEMES.khana.scenes.Backdrop!;
    await render(
      <Svg>
        <Backdrop />
      </Svg>,
    );
    expect(paths()).toEqual([...parts('calm').backdrop.matchAll(/ d="([^"]*)"/g)].map((m) => m[1]));
    expect(moves()).toEqual([]);
    expect((Backdrop as unknown as { $$typeof: symbol }).$$typeof).toBe(Symbol.for('react.memo'));
  });

  // One moving part redraws the whole `Svg` every frame on Android.
  it.each([
    ['calm', 60],
    ['uneasy', 65],
    ['danger', 80],
    ['lastLife', 100],
  ] as const)('redraws no more than the limit at %s: %i shapes', async (stage, limit) => {
    await render(scene(stage));
    expect(shapes().length).toBeGreaterThan(35);
    expect(shapes().length).toBeLessThanOrEqual(limit);
  });

  it('keeps the last life once the lives are gone, label and all', async () => {
    const hook = await render(scene('lastLife'));
    const last = paths();
    await hook.rerender(scene('out', true));
    expect(paths()).toEqual(last);
    expect(mounted('hero')).toEqual(['lastLife']);
    expect(THEMES.khana.scenes.gameLabelFor!('out')).toBe(mockupSvg('lastLife')[1]);
    expect(THEMES.khana.scenes.labels.game).toBe(mockupSvg('calm')[1]);
    expect(THEMES.khana.scenes.gameKeepTop).toBe(SHEET.gameKeepTop);
  });
});

describe('the Khana loops', () => {
  it.each(STAGES)('moves what the motion sheet moves at %s, by as much', (stage) => {
    const { T, ...values } = SHEET.loops[SHEET_NAME[stage]];
    expect(KHANA_LOOPS[stage].periodMs).toBe(T);
    expect(table(KHANA_LOOPS[stage].parts, built)).toEqual(table(values as unknown as Record<string, MotionValue>, fromSheet));
  });

  it("moves the kitchen as the sheet does, on the kitchen's own round", () => {
    expect(MOTION.kitchenLoopMs).toBe(SHEET.kitchenMs);
    expect(table(KHANA_KITCHEN_LOOPS, built)).toEqual(table(SHEET.kitchen, fromSheet));
  });

  it('makes whole cycles in a round, none shorter than a second', () => {
    const rounds = [
      ...STAGES.map((s) => [KHANA_LOOPS[s].periodMs, KHANA_LOOPS[s].parts] as const),
      [MOTION.kitchenLoopMs, KHANA_KITCHEN_LOOPS] as const,
    ];
    for (const [periodMs, loops] of rounds) {
      for (const { cycles = 1 } of Object.values(loops)) {
        expect(Number.isInteger(cycles)).toBe(true);
        expect(periodMs / cycles).toBeGreaterThanOrEqual(1000);
      }
    }
  });

  it.each(STAGES)('starts the %s clock and the kitchen clock', async (stage) => {
    await render(scene(stage));
    expect(clocks().sort()).toEqual([KHANA_LOOPS[stage].periodMs, MOTION.kitchenLoopMs].sort());
    expect(fades()).toEqual([]);
  });

  // The owner's rule: nothing scales for depth or emphasis.
  it.each(STAGES)('only shifts, turns and fades at %s: nothing changes size', async (stage) => {
    for (const phase of [0.11, 0.25, 0.4, 0.73]) {
      clear();
      holdAt(phase);
      const hook = await render(scene(stage));
      const all = now();
      expect(all.filter((m) => !isStill(m)).length).toBeGreaterThan(5);
      expect(all.filter((m) => !isRigid(m))).toEqual([]);
      await hook.unmount();
    }
  });

  // A shape's own opacity of fill or stroke overrides the loop's fade: it would never fade, and jump back.
  it.each(STAGES)('leaves no shape in a fading part with paint of its own at %s', async (stage) => {
    await render(scene(stage));
    const fading = nodes(screen.toJSON()).filter((n) => n.type === 'RNSVGGroup' && n.props.fillOpacity !== undefined);
    const inside = fading.flatMap(nodes).filter((n) => SHAPE.test(n.type));
    expect(inside.length).toBeGreaterThan(3);
    expect(inside.filter((n) => n.props.fillOpacity !== undefined || n.props.strokeOpacity !== undefined)).toEqual([]);
  });

  it('keeps one kitchen clock through stage changes and an Undo', async () => {
    jest.useFakeTimers();
    const hook = await render(scene('calm'));
    clear();
    for (const stage of ['uneasy', 'danger', 'lastLife', 'danger', 'lastLife', 'out'] as const) {
      await hook.rerender(scene(stage, true));
      await act(async () => void jest.advanceTimersByTime(MOTION.unhurriedLastLifeChangeMs));
    }
    expect(clocks()).not.toContain(MOTION.kitchenLoopMs);
    expect(clocks().length).toBeGreaterThan(0);
  });

  it('is left alone, not even re-rendered, by a guess that keeps the stage', async () => {
    const hook = await render(scene('calm'));
    clear();
    await hook.rerender(scene('calm', true, 1));
    expect(animatedPropsResults).toEqual([]);
    expect(sharedValueSets).toEqual([]);
  });

  it('is still under reduce motion, and changes by a plain fade', async () => {
    mockReduced = true;
    holdAt(0.25);
    const hook = await render(scene('calm'));
    expect(clocks()).toEqual([]);
    expect(moves().length).toBeGreaterThan(0);
    expect(now().filter((m) => !isStill(m))).toEqual([]);
    for (const stage of ['uneasy', 'danger', 'lastLife', 'danger'] as const) {
      clear();
      await hook.rerender(scene(stage, true));
      expect(clocks()).toEqual([]);
      expect(new Set(fades())).toEqual(new Set([MOTION.reducedFadeMs]));
      for (const move of moves()) expect(near(move.matrix, IDENTITY)).toBe(true);
    }
  });
});

describe('a Khana stage change', () => {
  const CHANGES: [Still, Still, number][] = [
    ['calm', 'uneasy', MOTION.unhurriedStageChangeMs],
    ['uneasy', 'danger', MOTION.unhurriedStageChangeMs],
    ['danger', 'lastLife', MOTION.unhurriedLastLifeChangeMs],
    ['lastLife', 'danger', MOTION.reliefMs],
    ['danger', 'uneasy', MOTION.reliefMs],
  ];

  it('takes as long as the motion sheet says', () => {
    expect([SHEET.changes.uneasy.ms, SHEET.changes.danger.ms, SHEET.changes.last.ms]).toEqual(CHANGES.slice(0, 3).map((c) => c[2]));
  });

  it.each(CHANGES)('goes from %s to %s in %i ms', async (from, to, ms) => {
    jest.useFakeTimers();
    const hook = await render(scene(from));
    clear();
    await hook.rerender(scene(to, true));
    expect(mounted('hero')).toEqual([from, to]);
    // A step to a worse stage swaps its art in 200 ms and travels for the whole change.
    expect(new Set(fades())).toEqual(new Set(ms > MOTION.reliefMs ? [ms, MOTION.stageCrossfadeMs] : [ms]));
    await act(async () => void jest.advanceTimersByTime(ms));
    for (const slot of ['cat', 'flames', 'steam', 'cooker', 'hero']) expect(mounted(slot)).toEqual([to]);
  });

  // Each fading layer has its travel's clock (the whole change) and its paint's, which is fast unless the slot is slow.
  it.each([
    // cat, flames, steam, dal, cooker, effects and hero in pairs, the thali going and the splats coming: the splats are slow.
    ['uneasy', 'danger', 16, 1],
    // cat, splats, flames, steam, dal, cooker and hero in pairs, the tint and the floor ladle: the tint and splats are slow.
    ['danger', 'lastLife', 16, 3],
  ] as const)('fades the splats and tint over the whole of %s to %s', async (from, to, layers, slow) => {
    const hook = await render(scene(from));
    clear();
    await hook.rerender(scene(to, true));
    expect(fades().filter((ms) => ms === MOTION.stageCrossfadeMs)).toHaveLength(layers - slow);
  });

  it('never fades the flames or thali from calm to uneasy, which share them', async () => {
    jest.useFakeTimers();
    const hook = await render(scene('calm'));
    await hook.rerender(scene('uneasy', true));
    for (const slot of ['flames', 'thali']) expect(mounted(slot)).toEqual(['calm']);
    await act(async () => void jest.advanceTimersByTime(MOTION.unhurriedStageChangeMs));
    for (const slot of ['flames', 'thali']) expect(mounted(slot)).toEqual(['uneasy']);
  });

  it('leaves the effects the two stages share on the danger layer until the last life has arrived', async () => {
    jest.useFakeTimers();
    const hook = await render(scene('danger'));
    await hook.rerender(scene('lastLife', true));
    expect(mounted('effects')).toEqual(['danger']);
    await act(async () => void jest.advanceTimersByTime(MOTION.unhurriedLastLifeChangeMs));
    expect(mounted('effects')).toEqual(['lastLife']);
  });

  // A remount would restart the layer: the same node must live through the change and on.
  it.each([
    ['flames', 'calm', 'uneasy'],
    ['thali', 'calm', 'uneasy'],
    ['effects', 'danger', 'lastLife'],
  ] as const)('never remounts the %s from %s to %s', async (slot, from, to) => {
    jest.useFakeTimers();
    const hook = await render(scene(from));
    const layer = screen.getByTestId(`khana-${slot}-${from}`);
    await hook.rerender(scene(to, true));
    expect(screen.getByTestId(`khana-${slot}-${from}`)).toBe(layer);
    await act(async () => void jest.advanceTimersByTime(MOTION.unhurriedLastLifeChangeMs));
    expect(screen.getByTestId(`khana-${slot}-${to}`)).toBe(layer);
  });

  it('takes the thali off its hook into danger, and the ladle is on the floor only on the last life', async () => {
    jest.useFakeTimers();
    const hook = await render(scene('uneasy'));
    await hook.rerender(scene('danger', true));
    await act(async () => void jest.advanceTimersByTime(MOTION.unhurriedStageChangeMs));
    expect(mounted('thali')).toEqual([]);
    expect(mounted('floorLadle')).toEqual([]);
    await hook.rerender(scene('lastLife', true));
    await act(async () => void jest.advanceTimersByTime(MOTION.unhurriedLastLifeChangeMs));
    for (const slot of ['tint', 'floorLadle']) expect(mounted(slot)).toEqual(['lastLife']);
  });

  /** How every part stands with the fades half way, the dying loops stilled. */
  const halfWay = async (from: Still, to: Still) => {
    holdAt(0);
    const hook = await render(scene(from));
    holdFades();
    clear();
    await hook.rerender(scene(to, true));
    return now();
  };

  it.each([
    ['calm', 'uneasy', 'uneasy'],
    ['uneasy', 'danger', 'danger'],
    ['danger', 'lastLife', 'last'],
    // A challenge can skip a stage: the parts still start from where the sheet has them.
    ['calm', 'danger', 'danger'],
  ] as const)('starts the parts from %s to %s where the motion sheet has them', async (from, to, sheet) => {
    const all = await halfWay(from, to);
    const { ms, ...values } = SHEET.changes[sheet];
    expect(ms).toBeGreaterThan(0);
    const wanted = Object.values(values as unknown as Record<string, MotionValue>).map(({ x = 0, y = 0, r = 0, p }) =>
      matrixOf(x / 2, y / 2, r / 2, 1, pivot(p) as [number, number]),
    );
    const travelled = all.filter((m) => !near(m.matrix, IDENTITY));
    for (const want of wanted) expect(travelled.some((m) => near(m.matrix, want))).toBe(true);
    for (const m of travelled) expect(wanted.some((want) => near(m.matrix, want))).toBe(true);
    expect(all.filter((m) => !isRigid(m))).toEqual([]);
  });

  // An Undo can come before the swing has ended.
  it.each([
    ['uneasy', 'danger', 'danger'],
    ['danger', 'lastLife', 'last'],
  ] as const)('fades a swing from %s to %s from where it had got to, on an Undo', async (from, to, sheet) => {
    jest.useFakeTimers();
    holdAt(0);
    const hook = await render(scene(from));
    holdFades();
    await hook.rerender(scene(to, true));
    clear();
    await hook.rerender(scene(from, true));
    const travelled = now().filter((m) => !near(m.matrix, IDENTITY));
    const { ms, ...values } = SHEET.changes[sheet];
    expect(ms).toBeGreaterThan(MOTION.reliefMs);
    // Still half way, as the swing was: not snapped to its drawn place.
    for (const { x = 0, y = 0, r = 0, p } of Object.values(values as unknown as Record<string, MotionValue>)) {
      const want = matrixOf(x / 2, y / 2, r / 2, 1, pivot(p) as [number, number]);
      expect(travelled.some((m) => near(m.matrix, want))).toBe(true);
    }
  });

  it.each([
    ['lastLife', 'danger'],
    ['danger', 'uneasy'],
    ['uneasy', 'calm'],
    ['lastLife', 'calm'],
  ] as const)('only fades from %s back to %s: nothing travels', async (from, to) => {
    const all = await halfWay(from, to);
    expect(all.length).toBeGreaterThan(5);
    expect(all.filter((m) => !near(m.matrix, IDENTITY))).toEqual([]);
  });
});

describe('the Khana game screen', () => {
  const view = (run: RunState) => (
    // A Classic run's own rules: seven lives, none locked.
    <GameView
      rules={currentRules('medium')}
      theme={THEMES.khana}
      run={run}
      mode="run"
      runMode="classic"
      onPress={jest.fn()}
      onPower={jest.fn()}
      powerEnabled={[false, false, false, false]}
      onBack={jest.fn()}
    />
  );
  const start = () => beginWord(startRun('khana', 'medium'), word('PANI PURI'), false);

  it('counts seven whistles as SEETI, with no other writing for them', async () => {
    await render(view(start()));
    expect(screen.getByText('SEETI')).toBeTruthy();
    expect(screen.getAllByTestId('life-mark')).toHaveLength(7);
  });

  it.each([
    [0, 'calm'],
    [1, 'calm'],
    [2, 'uneasy'],
    [3, 'uneasy'],
    [4, 'danger'],
    [5, 'danger'],
    [6, 'lastLife'],
    [7, 'lastLife'],
  ] as const)('after %i misses draws %s', async (livesLost, stage) => {
    await render(view({ ...start(), livesLost, status: livesLost === 7 ? 'over' : 'playing' }));
    expect(mounted('hero')).toEqual([stage]);
  });

  it('keeps the stage through a solve', async () => {
    const hook = await render(view({ ...start(), livesLost: 4 }));
    await hook.rerender(view({ ...start(), livesLost: 4, status: 'solved' }));
    expect(mounted('hero')).toEqual(['danger']);
  });
});
