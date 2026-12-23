/** #213: Safar's living stages over the gorge, the valley clock behind them, and the PLANKS sign. */
/// <reference types="node" />
import { act, render, screen } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';
import Svg from 'react-native-svg';

import { word } from '@/game/__tests__/helpers';
import type { DangerStage } from '@/game/danger';
import { lifeMarks } from '@/game/difficulty';
import { beginWord, startRun } from '@/game/run';
import { GameView } from '@/screens/GameView';
import * as reanimated from '../../../__mocks__/react-native-reanimated';
import { animatedPropsResults, animatedPropsUpdaters, cancelled, sharedValueSets } from '../../../__mocks__/react-native-reanimated';
import { splitParts } from '../../../scripts/lib/portScenes';

import { MOTION } from '../motion';
import { loopAt, matrixOf, movedBy, phaseOf } from '../scenes/hero/motion';
import { SAFAR_LOOPS, safarGameLabel } from '../scenes/safar/SafarGame';
import { NECK } from '../scenes/safar/SafarUndo';
import { VALLEY_LOOPS } from '../scenes/safar/SafarValley';
import { THEMES } from '../themes';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
let mockReduced = false;
jest.mock('@/lib/reducedMotion', () => ({
  reducedMotion: { get: () => mockReduced, subscribe: () => () => {} },
}));

const STILL_STAGES = ['calm', 'uneasy', 'danger', 'lastLife'] as const;
type Still = (typeof STILL_STAGES)[number];
const MOCKUPS: Record<Still, string> = { calm: 'SafarCalm', uneasy: 'SafarUneasy', danger: 'SafarDanger', lastLife: 'SafarLastLife' };

const scene = (stage: DangerStage, animate = false, livesLost = 0) => {
  const Scene = THEMES.safar.scenes.Game;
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
const drawn = () => nodes(screen.toJSON());
const SHAPE = /^RNSVG(Path|Rect|Circle|Ellipse|Line)$/;
const shapes = () => drawn().filter((n) => SHAPE.test(n.type));
const paths = () => shapes().flatMap((n) => (typeof n.props.d === 'string' ? [n.props.d] : []));
/** The stages whose layer is mounted for a slot, bottom first. */
const mounted = (slot: string) =>
  [...JSON.stringify(screen.toJSON()).matchAll(new RegExp(`"safar-${slot}-(\\w+)"`, 'g'))].map((m) => m[1]);

interface Recorded {
  kind: string;
  duration?: number;
  animation?: Recorded;
}
const animations = () => sharedValueSets.filter((v): v is Recorded => typeof v === 'object');
/** The rounds of the clocks started. */
const clocks = () => animations().flatMap((a) => (a.kind === 'repeat' ? [a.animation!.duration] : []));
/** The plain timings: the train's passes, which have an end callback, are not fades. */
const fades = () => animations().flatMap((a) => (a.kind === 'timing' && !('callback' in a) ? [a.duration] : []));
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
const isStill = (m: Move) =>
  m.matrix.every((v, i) => v === IDENTITY[i]) && [m.opacity, m.fillOpacity ?? 1, m.strokeOpacity ?? 1].every((v) => v === 1);
/** A turn and a shift only: both axes keep their length and stay square to each other. */
const isRigid = ({ matrix: [a, b, c, d] }: Move) =>
  Math.abs(a * a + b * b - 1) < 1e-9 && Math.abs(c - -b) < 1e-9 && Math.abs(d - a) < 1e-9;
/** Holds every clock started from now at `phase` of its round: the mock keeps the animation itself as the phase. */
const holdAt = (phase: number) => jest.spyOn(reanimated, 'withRepeat').mockReturnValue(phase as never);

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

const mockup = (stage: Still) => fs.readFileSync(path.resolve(__dirname, `../../../design/source/${MOCKUPS[stage]}.dc.html`), 'utf8');
const mockupSvg = (stage: Still) => /<svg[^>]*viewBox="0 0 366 200"[^>]*aria-label="([^"]*)"[^>]*>([\s\S]*?)<\/svg>/.exec(mockup(stage))!;
/** A mockup's shapes, by whether they are in the still backdrop or drawn in front of it. */
const mockupArt = (stage: Still) => {
  const { parts } = splitParts(mockupSvg(stage)[2]);
  const art = (markup: string) => ({
    count: [...markup.matchAll(/<(path|rect|circle|ellipse|line)\b/g)].length,
    paths: [...markup.matchAll(/ d="([^"]*)"/g)].map((m) => m[1]),
  });
  const { backdrop, ...front } = parts as Record<string, string>;
  return { backdrop: art(backdrop), front: art(Object.values(front).join('')) };
};

describe('the Safar stages', () => {
  // Path for path and in order: nothing lost, doubled or drawn under what it covers, and no backdrop redrawn.
  it.each(STILL_STAGES)('draws the %s still in front of the backdrop, as the mockup has it', async (stage) => {
    await render(scene(stage));
    const { front } = mockupArt(stage);
    expect(shapes()).toHaveLength(front.count);
    expect(paths()).toEqual(front.paths);
    expect(mounted('hero')).toEqual([stage]);
    expect(THEMES.safar.scenes.gameLabelFor!(stage)).toBe(mockupSvg(stage)[1]);
  });

  it('takes the stages away once the lives are gone, for the fall', async () => {
    await render(scene('out'));
    for (const slot of ['hero', 'goat', 'rail', 'friends']) expect(mounted(slot)).toEqual([]);
    expect(safarGameLabel('out')).toBe(THEMES.safar.scenes.labels.lose);
    expect(safarGameLabel('out')).not.toBe(safarGameLabel('lastLife'));
    expect(THEMES.safar.scenes.labels.game).toBe(safarGameLabel('calm'));
  });

  it('draws the still gorge apart, on the backdrop', async () => {
    const Backdrop = THEMES.safar.scenes.Backdrop!;
    await render(
      <Svg>
        <Backdrop />
      </Svg>,
    );
    const { backdrop } = mockupArt('calm');
    expect(shapes()).toHaveLength(backdrop.count);
    expect(paths()).toEqual(backdrop.paths);
    expect(moves()).toEqual([]);
  });

  // One moving part redraws the whole `Svg` every frame on Android.
  it.each([
    ['calm', 110],
    ['uneasy', 115],
    ['danger', 125],
    ['lastLife', 125],
  ] as const)('redraws no more than the limit at %s: %i shapes', async (stage, limit) => {
    await render(scene(stage));
    expect(shapes().length).toBeGreaterThan(80);
    expect(shapes().length).toBeLessThanOrEqual(limit);
  });

  it('does not draw the still gorge again when the screen around it re-renders', () => {
    expect((THEMES.safar.scenes.Backdrop as unknown as { $$typeof: symbol }).$$typeof).toBe(Symbol.for('react.memo'));
  });

  it('keeps the red tint off the cliffs and grass, following their outline', () => {
    const { parts } = splitParts(mockupSvg('lastLife')[2]) as { parts: Record<string, string> };
    const tint = polygons(/ d="([^"]*)"/.exec(parts.tint)![1]);
    const cliffs = [...parts.backdrop.matchAll(/ d="([^"]*)" fill="#(?:8A5148|6A3B3E|4E9A5B|7CC36C)"/g)].flatMap((m) => polygons(m[1]));
    expect(cliffs.length).toBeGreaterThanOrEqual(5);
    let cliff = 0;
    let tintedCliff = 0;
    for (let x = 0.5; x < 366; x++) {
      for (let y = 100.5; y < 200; y++) {
        if (!cliffs.some((p) => inside(p, x, y))) continue;
        cliff++;
        if (tint.some((p) => inside(p, x, y))) tintedCliff++;
      }
    }
    expect(cliff).toBeGreaterThan(5000);
    expect(tintedCliff).toBe(0);
    // And it still covers the sky and the gorge.
    for (const [x, y] of [[10, 20], [187, 190], [356, 100]]) expect(tint.some((p) => inside(p, x, y))).toBe(true);
  });
});

describe('the Safar goat', () => {
  const part = (stage: Still, name: string) => (splitParts(mockupSvg(stage)[2]).parts as Record<string, string>)[name];

  it('has one body in all four stills, at one size, and no teeth to bare', () => {
    for (const stage of STILL_STAGES) {
      expect(part(stage, 'goat')).toBe(part('calm', 'goat'));
      for (const name of ['goat', 'goatHead']) expect(part(stage, name)).toContain('translate(24 146) scale(1.12 1.12)');
    }
    expect(new Set(STILL_STAGES.map((s) => part(s, 'goatHead'))).size).toBe(4);
  });

  // The rope is the goat's last move: nothing frays or parts it before then.
  it.each(STILL_STAGES)('leaves the rope whole at %s, unless it is the last life', async (stage) => {
    await render(scene(stage));
    const rail = JSON.stringify(screen.getByTestId(`safar-rail-${stage}`).toJSON());
    // One sweep from post to post, or the taut rope with a gap where the goat holds it and frayed strands.
    expect(/M45 106L64 118Q190 \d+ 329 106/.test(rail)).toBe(stage !== 'lastLife');
    expect(rail.includes('M84 118l-6 -5')).toBe(stage === 'lastLife');
  });
});

describe('the Safar loops', () => {
  it.each(STILL_STAGES)('starts the %s clock and the valley clock, from the still', async (stage) => {
    await render(scene(stage));
    expect(clocks().sort()).toEqual([SAFAR_LOOPS[stage].periodMs, MOTION.valleyLoopMs].sort());
    expect(fades()).toEqual([]);
    expect(moves().length).toBeGreaterThan(0);
  });

  it('keeps the approved, calm round lengths', () => {
    expect(STILL_STAGES.map((s) => SAFAR_LOOPS[s].periodMs)).toEqual([9600, 4000, 3200, 2400]);
    expect(MOTION.valleyLoopMs).toBe(24000);
  });

  it('makes whole cycles in a round, none shorter than a second', () => {
    const rounds = [...STILL_STAGES.map((s) => [SAFAR_LOOPS[s].periodMs, SAFAR_LOOPS[s].parts] as const), [MOTION.valleyLoopMs, VALLEY_LOOPS] as const];
    for (const [periodMs, parts] of rounds) {
      for (const { cycles = 1 } of Object.values(parts)) {
        expect(Number.isInteger(cycles)).toBe(true);
        expect(periodMs / cycles).toBeGreaterThanOrEqual(1000);
      }
    }
  });

  it('has a loop for every part the art marks to move, bar the goat (its body stays put) and the train (on its own clock)', () => {
    const dir = path.resolve(__dirname, '../scenes/ported');
    // The fall's, the Undo's and the win's parts move on tracks, not loops: safarFall, safarUndo and safarWin.test.tsx.
    const art = fs.readdirSync(dir).filter((f) => /^Safar(?!Fail|Repair|Run|Leap|Party)/.test(f)).map((f) => fs.readFileSync(path.join(dir, f), 'utf8'));
    const marked = new Set([...art.join('').matchAll(/<Move name="(\w+)">/g)].map((m) => m[1]));
    const looped = new Set([VALLEY_LOOPS, ...STILL_STAGES.map((s) => SAFAR_LOOPS[s].parts)].flatMap(Object.keys));
    // Danger's torn rope ends only fade, as the bridge mends.
    expect([...looped, 'goat', 'torn', 'train'].sort()).toEqual([...marked].sort());
  });

  // The owner's rule: nothing scales for depth or emphasis.
  it.each(STILL_STAGES)('only shifts, turns and fades at %s: nothing changes size', async (stage) => {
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

  it.each(STILL_STAGES)('moves the valley, the flags and both cloud layers at %s', async (stage) => {
    const phase = 0.3;
    holdAt(phase);
    const hook = await render(scene(stage));
    const all = now();
    // The clouds above him and below him, a share of their 480 units along.
    expect(all.filter((m) => Math.abs(m.matrix[4] - 480 * phase) < 1e-9 && m.matrix[5] === 0)).toHaveLength(2);
    // Every other valley part, by the shift or the fade its own loop gives it at this phase.
    for (const [name, loop] of Object.entries(VALLEY_LOOPS)) {
      if (loop.shape === 'ramp') continue;
      const s = loopAt(loop.shape, phaseOf(loop, phase));
      const shifted = movedBy(loop, s, undefined, 0);
      const paint = loop.opacity === undefined ? undefined : 1 + loop.opacity * s;
      const found = all.filter((m) => m.fillOpacity === paint && m.matrix.every((v, i) => Math.abs(v - shifted[i]) < 1e-9));
      expect([name, found.length > 0]).toEqual([name, true]);
    }
    await hook.unmount();
  });

  it('sways the calm hero with the deck and rail, so his feet stay on the planks', () => {
    const { deck, rail, hero } = SAFAR_LOOPS.calm.parts;
    expect(rail).toEqual(deck);
    expect(hero).toEqual(deck);
  });

  it('carries the clouds by their own spacing in a round, so they wrap without a jump', () => {
    for (const name of ['clouds', 'lowcloud'] as const) {
      expect(VALLEY_LOOPS[name]).toEqual({ shape: 'ramp', dx: 480 });
    }
    const art = fs.readFileSync(path.resolve(__dirname, '../scenes/ported/SafarCalmScene.tsx'), 'utf8');
    for (const name of ['clouds', 'lowcloud']) {
      const d = new RegExp(`<Move name="${name}">\\s*<Path d="([^"]*)"`).exec(art)![1];
      const starts = [...d.matchAll(/M(-?\d+) (\d+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
      const onScreen = starts.filter(([x]) => x >= 0 && x < 366);
      expect(onScreen.length).toBeGreaterThan(0);
      // What is on screen at the end of a round is what was there at its start.
      for (const [x, y] of onScreen) expect(starts).toContainEqual([x - 480, y]);
    }
  });

  it('is left alone, not even re-rendered, by a guess that keeps the stage', async () => {
    const hook = await render(scene('calm'));
    clear();
    // The first miss turns `animate` on without leaving calm.
    await hook.rerender(scene('calm', true, 1));
    expect(animatedPropsResults).toEqual([]);
    expect(sharedValueSets).toEqual([]);
  });

  it('keeps one valley clock through stage changes and an Undo', async () => {
    jest.useFakeTimers();
    const hook = await render(scene('calm'));
    clear();
    for (const stage of ['uneasy', 'danger', 'lastLife', 'danger', 'lastLife', 'out'] as const) {
      await hook.rerender(scene(stage, true));
      await act(async () => void jest.advanceTimersByTime(MOTION.unhurriedLastLifeChangeMs));
    }
    expect(clocks()).not.toContain(MOTION.valleyLoopMs);
    expect(clocks().length).toBeGreaterThan(0);
  });

  it('cancels both clocks, their amplitudes and the train on leaving the screen', async () => {
    const hook = await render(scene('calm'));
    await hook.unmount();
    expect(cancelled).toHaveLength(5);
  });

  it('is still under reduce motion, every star lit, and changes by a plain fade', async () => {
    mockReduced = true;
    holdAt(0.25);
    const hook = await render(scene('calm'));
    expect(clocks()).toEqual([]);
    expect(moves().length).toBeGreaterThan(0);
    expect(now().filter((m) => !isStill(m))).toEqual([]);
    for (const stage of ['uneasy', 'danger', 'lastLife'] as const) {
      clear();
      await hook.rerender(scene(stage, true));
      expect(clocks()).toEqual([]);
      expect(new Set(fades())).toEqual(new Set([MOTION.reducedFadeMs]));
      for (const move of moves()) expect(move.matrix).toEqual(IDENTITY);
    }
  });
});

describe('a Safar stage change', () => {
  const CHANGES: [Still, Still, number][] = [
    ['calm', 'uneasy', MOTION.unhurriedStageChangeMs],
    ['uneasy', 'danger', MOTION.unhurriedStageChangeMs],
    ['danger', 'lastLife', MOTION.unhurriedLastLifeChangeMs],
    ['lastLife', 'danger', MOTION.reliefMs],
    ['uneasy', 'calm', MOTION.reliefMs],
  ];

  it.each(CHANGES)('goes from %s to %s in %i ms (#236)', async (from, to, ms) => {
    jest.useFakeTimers();
    const hook = await render(scene(from));
    clear();
    await hook.rerender(scene(to, true));
    expect(ms).toBeLessThanOrEqual(900);
    expect(mounted('hero')).toEqual([from, to]);
    // A step to a worse stage swaps its art in 200 ms and travels for the whole change (#236).
    expect(new Set(fades())).toEqual(new Set(ms > MOTION.reliefMs ? [ms, MOTION.stageCrossfadeMs] : [ms]));
    await act(async () => void jest.advanceTimersByTime(ms));
    expect(mounted('hero')).toEqual([to]);
    for (const slot of ['friends', 'rail', 'goat', 'goatHead']) expect(mounted(slot)).toEqual([to]);
  });

  // One picture crossfaded with itself looks see-through half way. The head is a picture of its own per stage.
  it.each(CHANGES)('keeps the one goat body from %s to %s, and its old loop until the change ends', async (from, to, ms) => {
    jest.useFakeTimers();
    const hook = await render(scene(from));
    await hook.rerender(scene(to, true));
    expect(mounted('goat')).toEqual([from]);
    expect(mounted('goatHead')).toEqual([from, to]);
    await act(async () => void jest.advanceTimersByTime(ms));
    expect(mounted('goat')).toEqual([to]);
  });

  // The owner's rule, on the way between two stages too.
  it.each([
    ['calm', 'danger'],
    ['uneasy', 'danger'],
    ['danger', 'lastLife'],
    ['lastLife', 'danger'],
  ] as const)('nothing changes size from %s to %s', async (from, to) => {
    const matrices = await changing(from, to);
    expect(matrices.length).toBeGreaterThan(5);
    expect(moves().filter((m) => !isRigid(m))).toEqual([]);
  });

  it.each([
    ['its head lifts from 35 degrees low into danger', 'uneasy', 'danger', 35],
    ['its head reaches out from 25 degrees back on the last life', 'danger', 'lastLife', -25],
  ] as const)('%s', async (_, from, to, turn) => {
    const matrices = await changing(from, to);
    const want = matrixOf(0, 0, turn, 1, NECK);
    // The neck's outline and fill are two groups, and turn together.
    expect(matrices.filter((m) => m.every((v, i) => Math.abs(v - want[i]) < 1e-9))).toHaveLength(2);
  });

  it('takes the deck away on the last life, leaving the stub and the two halves', async () => {
    jest.useFakeTimers();
    const hook = await render(scene('danger'));
    await hook.rerender(scene('lastLife', true));
    await act(async () => void jest.advanceTimersByTime(MOTION.unhurriedLastLifeChangeMs));
    expect(mounted('deck')).toEqual([]);
    for (const slot of ['tint', 'wreckL', 'wreckR']) expect(mounted(slot)).toEqual(['lastLife']);
  });

  /** How the parts start out as a change begins: the arriving ones where the old stage had them. */
  const changing = async (from: Still, to: Still) => {
    holdAt(0);
    const hook = await render(scene(from));
    clear();
    await hook.rerender(scene(to, true));
    return moves().map((m) => m.matrix);
  };
  /** The plain shifts, past the floating-point crumbs of a part half way round its cycle. */
  const shifts = (matrices: number[][]) => matrices.filter(([a, b, , , e, f]) => a === 1 && b === 0 && Math.abs(e) + Math.abs(f) > 1e-6);

  // The goat stays on its cliff.
  it.each(CHANGES)('slides nothing but the hero from %s to %s', async (from, to) => {
    const matrices = await changing(from, to);
    // The hero's drop to or from the rope is the only shift a change makes.
    const drops = [from, to].includes('lastLife') ? [-24, 24, -26, 26] : [];
    expect(shifts(matrices).filter((m) => !drops.includes(m[5]))).toEqual([]);
  });

  it('drops him to the rope and the halves of the deck away', async () => {
    const matrices = await changing('danger', 'lastLife');
    expect(shifts(matrices)).toContainEqual([1, 0, 0, 1, 6, -24]);
    const close = (m: number[]) => matrices.some((x) => x.every((v, i) => Math.abs(v - m[i]) < 1e-9));
    expect(close(matrixOf(0, 0, -50, 1, [76, 149]))).toBe(true);
    expect(close(matrixOf(0, 0, 36, 1, [298, 149]))).toBe(true);
  });

  it('drops a loose plank out of the deck', async () => {
    const matrices = await changing('calm', 'uneasy');
    const flat = matrixOf(0, 0, -76, 1, [228, 165]);
    expect(matrices.some((x) => x.every((v, i) => Math.abs(v - flat[i]) < 1e-9))).toBe(true);
  });
});

describe('the Safar game screen', () => {
  it('counts planks on the lives sign', async () => {
    await render(
      <GameView
        theme={THEMES.safar}
        run={beginWord(startRun('safar', 'medium'), word('HAWA MAHAL'), false)}
        mode="run"
        runMode="classic"
        onPress={jest.fn()}
        onPower={jest.fn()}
        powerEnabled={[false, false, false, false]}
        onBack={jest.fn()}
      />,
    );
    expect(screen.getByText('PLANKS')).toBeTruthy();
    expect(screen.queryByText('COACHES')).toBeNull();
  });
});

type Point = [number, number];

/** The outlines of a path written with M, L, H, V, h, v and Z only, which is what the pixel art uses. */
function polygons(d: string): Point[][] {
  const out: Point[][] = [];
  let at: Point = [0, 0];
  for (const [, command, args] of d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
    const n = (args.match(/-?[\d.]+/g) ?? []).map(Number);
    if (command === 'M') out.push([(at = [n[0], n[1]])]);
    else if (command === 'L') out[out.length - 1].push((at = [n[0], n[1]]));
    else if (command === 'H') out[out.length - 1].push((at = [n[0], at[1]]));
    else if (command === 'V') out[out.length - 1].push((at = [at[0], n[0]]));
    else if (command === 'h') out[out.length - 1].push((at = [at[0] + n[0], at[1]]));
    else if (command === 'v') out[out.length - 1].push((at = [at[0], at[1] + n[0]]));
    else if (command === 'z' || command === 'Z') at = out[out.length - 1][0];
    else throw new Error(`Unexpected path command ${command}`);
  }
  return out;
}

function inside(polygon: Point[], x: number, y: number): boolean {
  let odd = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, ay] = polygon[i];
    const [bx, by] = polygon[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  }
  return odd;
}
