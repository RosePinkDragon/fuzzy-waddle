/** #216: Safar's Undo mends the bridge, on the movement of design/source/SafarUndoWin. */
/// <reference types="node" />
import { act, render, screen } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';
import Svg from 'react-native-svg';

import { word } from '@/game/__tests__/helpers';
import { SOLVED_PAUSE_MS } from '@/game/config';
import { lifeMarks } from '@/game/difficulty';
import { applyPowerUp, UNDO } from '@/game/powerUps';
import { beginWord, continueRun, guess, startRun, type RunState } from '@/game/run';
import type { SceneMoment } from '@/hooks/useSceneMoment';
import { GameView } from '@/screens/GameView';
import { sharedValueSets } from '../../../__mocks__/react-native-reanimated';
import { splitParts } from '../../../scripts/lib/portScenes';

import { MOTION, SAFAR_UNDO_BEAT } from '../motion';
import { framesOf } from '../scenes/hero/frames';
import type { Drawn } from '../scenes/hero/stages';
import { SafarGame } from '../scenes/safar/SafarGame';
import { undoTracks } from '../scenes/safar/SafarUndo';
import { THEMES } from '../themes';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
let mockReduced = false;
jest.mock('@/lib/reducedMotion', () => ({
  reducedMotion: { get: () => mockReduced, subscribe: () => () => {} },
}));

/** While set, the beat's clock is held here, and animated groups are drawn as posed at it. */
let mockAt: number | undefined;
jest.mock('react-native-reanimated', () => {
  const React = jest.requireActual('react');
  // The repo's own stand-in: a plain require of its path would come back here.
  const base = jest.requireActual('../../../__mocks__/react-native-reanimated');
  /** A new value draws every animated group again. */
  const Tick = React.createContext(0);
  const createAnimatedComponent = (Component: unknown) =>
    function Posed({ animatedProps, ...props }: { animatedProps: { update: () => { matrix?: number[] } } }) {
      React.useContext(Tick);
      // Otherwise the clocks hold the animations themselves, which pose nothing.
      if (mockAt === undefined) return React.createElement(Component, props);
      const { matrix, ...paint } = animatedProps.update();
      return React.createElement(Component, { ...props, ...paint, ...(matrix && { transform: `matrix(${matrix.join(' ')})` }) });
    };
  return {
    ...base,
    __esModule: true,
    Tick,
    default: { ...base.default, createAnimatedComponent },
    useAnimatedProps: (update: () => unknown) => ({ update }),
    withTiming: (...args: unknown[]) => mockAt ?? base.withTiming(...args),
    withRepeat: (...args: unknown[]) => (mockAt === undefined ? base.withRepeat(...args) : 0),
  };
});
const { Tick } = jest.requireMock('react-native-reanimated');

const source = (name: string) => fs.readFileSync(path.resolve(__dirname, `../../../design/source/${name}`), 'utf8');
const design = jest.requireActual('../../../design/source/SafarUndoWin.tracks.js');

const type = (run: RunState, letters: string) => [...letters].reduce((r, l) => guess(r, l).run, run);
const undo = (run: RunState) => applyPowerUp(run, UNDO, () => 0).run;
const begun = beginWord({ ...startRun('safar', 'medium'), powerUps: [3, 3, 3, 3] }, word('HAWA MAHAL'), false);
/** Lives left: 6 calm, 5 uneasy, 3 danger, 1 last life. */
const oneDown = type(begun, 'B');
const twoDown = type(begun, 'BC');
const fourDown = type(begun, 'BCDE');
const lastLife = type(begun, 'BCDEFG');

const view = (run: RunState, onPress = jest.fn()) => (
  <GameView
    theme={THEMES.safar}
    run={run}
    mode="run"
    runMode="classic"
    onPress={onPress}
    onPower={jest.fn()}
    powerEnabled={[false, false, false, false]}
    onBack={jest.fn()}
  />
);

const ids = (pattern: RegExp) => [...new Set([...JSON.stringify(screen.toJSON()).matchAll(pattern)].map((m) => m[1]))].sort();
/** The repair's mounted slots and frames, as `slot-frame` (or `slot-cast`). */
const repair = () => ids(/"safar-undo-(\w+-\w+)"/g);
const stages = () => ids(/"safar-hero-(calm|uneasy|danger|lastLife)"/g);
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
/** The plain timings: the train's passes, which have an end callback, are not fades. */
const fades = () =>
  (sharedValueSets as { kind?: string; duration?: number }[]).flatMap((v) => (v?.kind === 'timing' && !('callback' in v) ? [v.duration] : []));

beforeEach(() => {
  mockReduced = false;
  mockAt = undefined;
  sharedValueSets.length = 0;
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

describe("Safar's Undo repair", () => {
  it.each([
    ['the last life to danger', lastLife, 'lastLife', 'danger'],
    ['danger to uneasy', fourDown, 'danger', 'uneasy'],
    ['uneasy to calm', twoDown, 'uneasy', 'calm'],
    ['calm to calm, the stage it was at', oneDown, 'calm', 'calm'],
  ])('plays for 360 ms from %s, then leaves the new stage', async (_, before, from, to) => {
    const hook = await render(view(before));
    expect(stages()).toEqual([from]);
    expect(repair()).toEqual([]);
    await hook.rerender(view(undo(before)));
    // The stages make way: only one bridge is mounted.
    expect(stages()).toEqual([]);
    expect(repair()).toEqual(expect.arrayContaining(['hero-from', 'hero-mend', 'hero-to', 'planks-mend', 'glow-cast', 'spit-cast']));
    await wait(MOTION.reliefMs - 1);
    expect(repair()).not.toEqual([]);
    await wait(1);
    expect(repair()).toEqual([]);
    expect(stages()).toEqual([to]);
    expect(MOTION.reliefMs).toBe(360);
  });

  it.each([
    ['wrong', 'J', 'lastLife'],
    ['right', 'H', 'danger'],
  ])('takes a %s guess at once, and ends on its stage', async (_, letter, stage) => {
    const press = jest.fn();
    const after = undo(lastLife);
    const hook = await render(view(lastLife, press));
    await hook.rerender(view(after, press));
    await act(async () => void screen.getByTestId(`key-${letter}`).props.onClick({}));
    expect(press).toHaveBeenCalledWith(letter);
    await hook.rerender(view(type(after, letter), press));
    expect(repair()).toEqual([]);
    expect(stages()).toEqual([stage]);
  });

  it('starts again for a second Undo, from where the first one ended', async () => {
    const hook = await render(view(lastLife));
    await hook.rerender(view(undo(lastLife)));
    await wait(MOTION.reliefMs - 1);
    await hook.rerender(view(undo(undo(lastLife))));
    await wait(MOTION.reliefMs - 1);
    // Danger to danger: the old stage has its deck.
    expect(repair()).toContain('deck-from');
    expect(repair()).not.toContain('wreckL-cast');
    await wait(1);
    expect(repair()).toEqual([]);
  });

  it('plays for no other way lives come back, nor on a resumed run', async () => {
    const resumed = await render(view(undo(lastLife)));
    expect(repair()).toEqual([]);
    // A new word, with every life again.
    await resumed.rerender(view(beginWord({ ...undo(lastLife), livesLost: 0 }, word('CHAI'), false)));
    expect(repair()).toEqual([]);
    await resumed.unmount();

    // A solved word wins one back; a boss round refills them all.
    const solved = type(lastLife, 'HAWML');
    const boss = beginWord(startRun('safar', 'medium'), word('HAWA MAHAL'), true);
    for (const [before, after] of [
      [solved, continueRun(solved)],
      [type(boss, 'BC'), type(boss, 'BCHAWML')],
    ]) {
      expect(after.livesLost).toBeLessThan(before.livesLost);
      const hook = await render(view(before));
      await hook.rerender(view(after));
      expect(repair()).toEqual([]);
      await wait(SOLVED_PAUSE_MS);
      await hook.unmount();
    }
  });

  // The stage player fades only what differs, so nothing that stays turns see-through.
  it.each([
    ['the last life to danger', lastLife, ['danger', 'lastLife'], 'danger', [MOTION.reducedFadeMs]],
    ['calm to calm', oneDown, ['calm'], 'calm', []],
  ])("is the stages' own change under reduce motion, from %s", async (_, before, during, to, ms) => {
    mockReduced = true;
    const hook = await render(view(before));
    sharedValueSets.length = 0;
    await hook.rerender(view(undo(before)));
    expect(repair()).toEqual([]);
    expect(stages()).toEqual(during);
    // One goat, never faded into itself.
    expect(ids(/"safar-goat-(\w+)"/g)).toHaveLength(1);
    expect([...new Set(fades())]).toEqual(ms);
    await wait(MOTION.reducedFadeMs);
    expect(stages()).toEqual([to]);
    expect(MOTION.reducedFadeMs).toBe(150);
  });
});

/** The game art from the last life, as an Undo takes it to danger. `tick` draws posed parts again. */
const scene = (moment: SceneMoment, tick = 0) => (
  <Tick.Provider value={tick}>
    <Svg>
      <SafarGame marks={lifeMarks('medium', 0)} stage={moment.undone ? 'danger' : 'lastLife'} animate={moment.undone} moment={moment} />
    </Svg>
  </Tick.Provider>
);
const UNTOUCHED: SceneMoment = { undos: 0, undone: false };
const UNDONE: SceneMoment = { undos: 1, undone: true };

describe('the repair as designed', () => {
  const STAGES = ['calm', 'uneasy', 'danger', 'lastLife'] as const;
  // An Undo ends on the same stage or a safer one, never on the last life.
  const changes = STAGES.flatMap((from, i) =>
    STAGES.filter((to, j) => j <= i && to !== 'lastLife').map((to): [Drawn, Drawn] => [from, to]),
  );

  it.each(changes)('keys %s to %s as SafarUndoWin.tracks.js does', (from, to) => {
    expect(undoTracks(from, to)).toEqual(design.undoTracks(from, to));
  });

  it('switches its pictures when the tracks file does', () => {
    const at = framesOf<string>(SAFAR_UNDO_BEAT).map(({ frame, from }) => [frame, Math.round(from * MOTION.reliefMs)]);
    expect(at).toEqual(design.UNDO_FRAMES.map(({ frame, from }: { frame: string; from: number }) => [frame, from]));
    expect(design.UNDO_FRAMES[2].to).toBe(MOTION.reliefMs);
  });

  // One moving part redraws the whole `Svg` on Android, and the beat mounts all its frames.
  it('mounts no more than 320 shapes', async () => {
    const hook = await render(scene(UNTOUCHED));
    await hook.rerender(scene(UNDONE));
    expect(JSON.stringify(screen.toJSON()).match(/"type":"RNSVG(Path|Rect|Circle|Ellipse|Line)"/g)!.length).toBeLessThanOrEqual(320);
  });

  // The storyboard frames, from the last life to danger: the layers, their order and where each one is.
  it.each([20, 90, 150, 360])('at %i ms is the storyboard frame, shape for shape', async (ms) => {
    // The valley's clock is held at rest.
    mockAt = 0;
    const hook = await render(scene(UNTOUCHED));
    mockAt = ms / MOTION.reliefMs;
    await hook.rerender(scene(UNDONE));
    await hook.rerender(scene(UNDONE, 1));

    const frame = new RegExp(`<svg[^>]*aria-label="Safar Undo frame at ${ms} ms:[^"]*"[^>]*>([\\s\\S]*?)</svg>`).exec(
      source('SafarUndoWin.dc.html'),
    )![1];
    const want = shapesOf(frame.replace(/<use [^>]*><\/use>/g, ''));
    // The valley and the low cloud are the stages' own, drawn under and over the repair.
    const calm = /<svg[^>]*viewBox="0 0 366 200"[^>]*>([\s\S]*?)<\/svg>/.exec(source('SafarCalm.dc.html'))![1];
    const parts = splitParts(calm).parts as Record<string, string>;
    const got = visible(screen.toJSON()).slice(shapesOf(parts.valley).length, -shapesOf(parts.lowcloud).length);

    expect(want.length).toBeGreaterThan(80);
    expect(got.map((s) => s.what)).toEqual(want.map((s) => s.what));
    // The mockups round a pose to a tenth or so.
    expect(got.filter((s, i) => s.at.some((v, j) => Math.abs(v - want[i].at[j]) > (j < 4 ? 0.002 : 0.3)))).toEqual([]);
    // Nothing changes size.
    expect(got.filter(({ at: [a, b, c, d] }) => Math.abs(Math.hypot(a, b) - Math.hypot(c, d)) > 1e-9)).toEqual([]);
  });
});

type Matrix = number[];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
const times = ([a, b, c, d, e, f]: Matrix, [A, B, C, D, E, F]: Matrix): Matrix => [
  a * A + c * B,
  b * A + d * B,
  a * C + c * D,
  b * C + d * D,
  a * E + c * F + e,
  b * E + d * F + f,
];

/** A shape as it is seen: what it is, and where all the groups around it put it. */
interface Shape {
  what: string;
  at: Matrix;
}
const geometry = (props: Record<string, unknown>) =>
  typeof props.d === 'string'
    ? (props.d.match(/-?\d*\.?\d+/g) ?? []).map(Number).join(' ')
    : ['x', 'y', 'width', 'height', 'cx', 'cy', 'r', 'rx', 'ry'].map((k) => (props[k] === undefined ? '' : Number(props[k]))).join(' ');

/** The shapes on show in a rendered tree: those with no group around them painted out. */
function visible(node: unknown, at = IDENTITY, out: Shape[] = []): Shape[] {
  if (Array.isArray(node)) node.forEach((n) => visible(n, at, out));
  if (!node || typeof node !== 'object' || Array.isArray(node)) return out;
  const { type, props, children } = node as { type: string; props: Record<string, unknown>; children: unknown[] | null };
  if (props.fillOpacity === 0) return out;
  // The `Svg`'s own group only fits the art to its box.
  const here = Array.isArray(props.matrix) ? times(at, props.matrix as Matrix) : at;
  if (/^RNSVG(Path|Rect|Circle|Ellipse)$/.test(type)) out.push({ what: geometry(props), at: here });
  (children ?? []).forEach((c) => visible(c, here, out));
  return out;
}

function transformOf(text: string): Matrix {
  let m = IDENTITY;
  for (const [, op, args] of text.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const n = args.trim().split(/[\s,]+/).map(Number);
    const [a, b = op === 'scale' ? a : 0] = n;
    if (op === 'translate') m = times(m, [1, 0, 0, 1, a, b]);
    else if (op === 'scale') m = times(m, [a, 0, 0, b, 0, 0]);
    else if (op === 'rotate') {
      const [turn, x = 0, y = 0] = n;
      const cos = Math.cos((turn * Math.PI) / 180);
      const sin = Math.sin((turn * Math.PI) / 180);
      m = times(times(times(m, [1, 0, 0, 1, x, y]), [cos, sin, -sin, cos, 0, 0]), [1, 0, 0, 1, -x, -y]);
    } else throw new Error(`Unexpected transform ${op}`);
  }
  return m;
}

/** A mockup's shapes in drawing order. */
function shapesOf(body: string): Shape[] {
  const out: Shape[] = [];
  const open: Matrix[] = [IDENTITY];
  for (const [, closing, tag, attrs, selfClosing] of body.matchAll(/<(\/)?([a-z]+)([^>]*?)(\/)?>/g)) {
    if (closing) {
      if (tag === 'g') open.pop();
      continue;
    }
    const a = Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, v]));
    const top = open[open.length - 1];
    const at = a.transform ? times(top, transformOf(a.transform)) : top;
    if (tag !== 'g') out.push({ what: geometry(a), at });
    else if (!selfClosing) open.push(at);
  }
  return out;
}
