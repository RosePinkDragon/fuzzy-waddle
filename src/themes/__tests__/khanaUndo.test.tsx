/** #250: Khana's Undo, on the movement of design/source/KhanaUndoWin. */
/// <reference types="node" />
import { act, render, screen } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';
import Svg from 'react-native-svg';

import { word } from '@/game/__tests__/helpers';
import { lifeMarks } from '@/game/difficulty';
import { applyPowerUp, UNDO } from '@/game/powerUps';
import { beginWord, continueRun, guess, startRun, type RunState } from '@/game/run';
import { currentRules } from '@/game/runSnapshot';
import { GameView } from '@/screens/GameView';
import { sharedValueSets } from '../../../__mocks__/react-native-reanimated';
import { splitParts } from '../../../scripts/lib/portScenes';

import { MOTION } from '../motion';
import type { Drawn } from '../scenes/hero/stages';
import { KhanaGame } from '../scenes/khana/KhanaGame';
import { undoTracks } from '../scenes/khana/KhanaUndo';
import { THEMES } from '../themes';
import { shapesOf, visible } from './storyboard';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-reanimated', () => jest.requireActual('./storyboard').heldReanimated());
const { Tick, held: mockClock } = jest.requireMock('react-native-reanimated');
jest.setTimeout(30000);
let mockReduced = false;
jest.mock('@/lib/reducedMotion', () => ({
  reducedMotion: { get: () => mockReduced, subscribe: () => () => {} },
}));

const design = jest.requireActual('../../../design/source/KhanaUndoWin.tracks.js');
const source = (name: string) => fs.readFileSync(path.resolve(__dirname, `../../../design/source/${name}.dc.html`), 'utf8');
const STAGES: Drawn[] = ['calm', 'uneasy', 'danger', 'lastLife'];

const tree = () => JSON.stringify(screen.toJSON());
const ids = (pattern: RegExp) => [...new Set([...tree().matchAll(pattern)].map((m) => m[1]))].sort();
/** The Undo's mounted pictures. */
const undo = () => ids(/"khana-undo-(\w+)-cast"/g);
const hiss = () => tree().includes('"khana-hiss-hiss-cast"');
const stages = () => ids(/"khana-hero-(calm|uneasy|danger|lastLife)"/g);
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));

interface Recorded {
  kind?: string;
  duration?: number;
}
const timings = () => (sharedValueSets as Recorded[]).flatMap((v) => (v?.kind === 'timing' ? [v.duration] : []));

interface Node {
  type: string;
  props: Record<string, unknown>;
  children: (Node | string)[] | null;
}
const nodes = (node: unknown): Node[] => {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(nodes);
  const n = node as Node;
  return [n, ...(n.children ?? []).flatMap(nodes)];
};
const SHAPE = /^RNSVG(Path|Rect|Circle|Ellipse|Line)$/;
const shapes = () => nodes(screen.toJSON()).filter((n) => SHAPE.test(n.type)).length;

beforeEach(() => {
  mockReduced = false;
  mockClock.at = undefined;
  sharedValueSets.length = 0;
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

/** The game art on its own, after `undos` Undos of which the last is still news or not. */
const scene = (stage: Drawn, undos = 0, undone = false, tick = 0) => (
  <Tick.Provider value={tick}>
    <Svg>
      <KhanaGame marks={lifeMarks('medium', 0)} stage={stage} animate moment={{ undos, undone }} />
    </Svg>
  </Tick.Provider>
);

/** The scene `t` ms into an Undo from `from` to `to`. */
async function playing(from: Drawn, to: Drawn, t: number) {
  mockClock.at = t / MOTION.khanaUndoMs;
  const hook = await render(scene(from));
  await hook.rerender(scene(to, 1, true, 1));
  // Once more, now that the beat's clock is set.
  await hook.rerender(scene(to, 1, true, 2));
  return hook;
}

describe("Khana's Undo tracks", () => {
  it('are the approved ones, for every stage it can start and end on', () => {
    for (const from of STAGES) {
      for (const to of STAGES) expect([from, to, undoTracks(from, to)]).toEqual([from, to, design.undoTracks(from, to)]);
    }
    expect(MOTION.khanaUndoMs).toBe(design.UNDO_MS);
    expect(MOTION.reducedFadeMs).toBe(design.REDUCED_FADE_MS);
  });

  const frames = [
    ...source('KhanaUndoWin').matchAll(/<svg[^>]*aria-label="Khana undo (\w+) to (\w+) at (\d+) ms"[^>]*>([\s\S]*?)<\/svg>/g),
  ].map(([, from, to, t, body]) => [from as Drawn, to as Drawn, Number(t), body] as const);

  it('has three storyboard frames', () => expect(frames).toHaveLength(3));

  const partsOf = (markup: string) => splitParts(markup).parts as Record<string, string>;
  const [calmStill] = [...source('KhanaCalm').matchAll(/<svg[^>]*aria-label="[^"]*"[^>]*>([\s\S]*?)<\/svg>/g)].map((m) => m[1]);
  /** A flame is a triangle on the burner's foot. Two of a kind are one path in the storyboard, two in the port. */
  const triangles = ({ what }: { what: string }) => {
    const n = what.split(' ');
    const all = n.length % 6 ? [] : Array.from({ length: n.length / 6 }, (_, i) => n.slice(i * 6, i * 6 + 6));
    return all.every((t) => t[1] === '144' && t[5] === '144') ? all.map((t) => t.join(' ')) : [];
  };
  const isFlame = (s: { what: string }) => triangles(s).length > 0;

  it.each(frames)('from %s to %s at %i ms is the storyboard frame, shape for shape', async (from, to, t, body) => {
    await playing(from, to, t);
    const { backdrop, tint = '', kitchen, ...front } = partsOf(body);
    expect(backdrop).toBeTruthy();
    // The storyboard puts the tint over the kitchen, unlike the stills, and has calm's steam where it was before #248.
    if (to === 'calm') front.steam = partsOf(calmStill).steam;
    const want = shapesOf(tint + kitchen + Object.values(front).join('')).filter((s) => !isFlame(s));
    const got = visible(screen.toJSON()).filter((s) => !isFlame(s));
    expect(want.length).toBeGreaterThan(50);
    expect(got.map((s) => s.what)).toEqual(want.map((s) => s.what));
    // The mockups round a pose to a tenth or so.
    expect(got.filter((s, i) => s.at.some((v, j) => Math.abs(v - want[i].at[j]) > (j < 4 ? 0.005 : 0.3)))).toEqual([]);
    const flames = (all: { what: string }[]) => all.flatMap(triangles).sort();
    expect(flames(visible(screen.toJSON()))).toEqual(flames(shapesOf(front.flames)));
  });
});

describe("Khana's Undo as it plays", () => {
  const STEPS = [
    ['lastLife', 'danger'],
    ['danger', 'uneasy'],
    ['uneasy', 'calm'],
  ] as const;

  it.each(STEPS)('takes the stages’ place from %s to %s, then gives it back', async (from, to) => {
    const hook = await render(scene(from));
    sharedValueSets.length = 0;
    await hook.rerender(scene(to, 1, true));
    expect(stages()).toEqual([]);
    expect(undo()).toEqual(expect.arrayContaining(['heroBefore', 'heroAfter', 'cookerBefore', 'cookerAfter', 'hiss']));
    // One clock, at the Undo's own length, not the lives sign's.
    expect(timings()).toEqual([MOTION.khanaUndoMs]);
    await wait(MOTION.khanaUndoMs);
    expect(undo()).toEqual([]);
    expect(stages()).toEqual([to]);
  });

  it.each(STAGES)('only hisses over the running %s stage when the stage stays', async (stage) => {
    const hook = await render(scene(stage));
    const hero = screen.getByTestId(`khana-hero-${stage}`);
    const before = shapes();
    sharedValueSets.length = 0;
    await hook.rerender(scene(stage, 1, true));
    expect(hiss()).toBe(true);
    expect(undo()).toEqual([]);
    expect(screen.getByTestId(`khana-hero-${stage}`)).toBe(hero);
    expect(shapes()).toBe(before + 2);
    expect(sharedValueSets.filter((v) => typeof v === 'object')).toEqual([
      expect.objectContaining({ kind: 'timing', duration: MOTION.khanaUndoMs }),
    ]);
    await wait(MOTION.khanaUndoMs);
    expect(hiss()).toBe(false);
  });

  it('plays afresh for a second Undo, whether or not it steps the stage back', async () => {
    const hook = await render(scene('danger'));
    await hook.rerender(scene('danger', 1, true));
    sharedValueSets.length = 0;
    await hook.rerender(scene('danger', 2, true));
    expect(timings()).toEqual([MOTION.khanaUndoMs]);
    await wait(MOTION.khanaUndoMs - 100);
    await hook.rerender(scene('uneasy', 3, true));
    expect(undo()).toContain('thali');
    expect(hiss()).toBe(false);
    await wait(MOTION.khanaUndoMs - 1);
    expect(undo()).not.toEqual([]);
    await wait(1);
    expect(undo()).toEqual([]);
  });

  it.each([
    ['steps back', 'uneasy'],
    ['stays', 'danger'],
  ] as const)('ends at once on the next guess, where the stage %s', async (_, to) => {
    const hook = await render(scene('danger'));
    await hook.rerender(scene(to, 1, true));
    expect(hiss() || undo().length > 0).toBe(true);
    await hook.rerender(scene(to, 1, false));
    expect(hiss()).toBe(false);
    expect(undo()).toEqual([]);
    expect(stages()).toEqual([to]);
  });

  it.each([...STEPS, ['danger', 'danger'] as const])('does not play from %s to %s under reduce motion', async (from, to) => {
    mockReduced = true;
    const hook = await render(scene(from));
    sharedValueSets.length = 0;
    await hook.rerender(scene(to, 1, true));
    expect(hiss()).toBe(false);
    expect(undo()).toEqual([]);
    expect(new Set(timings())).toEqual(new Set(from === to ? [] : [MOTION.reducedFadeMs]));
  });

  /** How much a shape's groups enlarge it. */
  const size = ({ at: [a, b, c, d] }: { at: number[] }) => Math.abs(a * d - b * c).toFixed(3);
  /** The sizes the art is drawn at. */
  const drawnSizes = new Set(
    ['KhanaCalm', 'KhanaUneasy', 'KhanaDanger', 'KhanaLastLife', 'KhanaUndoWinArt'].flatMap((name) => shapesOf(source(name)).map(size)),
  );

  it.each(STEPS)('only shifts, turns and fades from %s to %s: nothing changes size', async (from, to) => {
    for (const t of [90, 200, 280, 450, 500]) {
      await playing(from, to, t);
      const got = visible(screen.toJSON());
      expect(got.length).toBeGreaterThan(50);
      expect([t, got.filter((s) => !drawnSizes.has(size(s)))]).toEqual([t, []]);
      await screen.unmount();
    }
  });

  // A group with a paint of its own shows it whatever the group around it says.
  it.each(STEPS)('never puts a part that fades inside another from %s to %s', async (from, to) => {
    await playing(from, to, 200);
    const painted = nodes(screen.toJSON()).filter((n) => !SHAPE.test(n.type) && n.props.fillOpacity !== undefined);
    expect(painted.length).toBeGreaterThan(5);
    // The frames' own groups are all full.
    for (const group of painted.filter((n) => !String(n.props.testID).startsWith('khana-undo'))) {
      const inside = nodes(group).slice(1);
      expect(inside.filter((n) => n.props.fillOpacity !== undefined && !SHAPE.test(n.type))).toEqual([]);
    }
  });

  // Android draws every mounted shape each frame, the hidden ones too.
  it.each(STEPS)('mounts no more than 250 shapes from %s to %s', async (from, to) => {
    await playing(from, to, 200);
    expect(shapes()).toBeGreaterThan(100);
    expect(shapes()).toBeLessThanOrEqual(250);
  });
});

describe('Khana’s Undo on the game screen', () => {
  const view = (run: RunState) => (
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
  const type = (run: RunState, letters: string) => [...letters].reduce((r, l) => guess(r, l).run, run);
  const begun = beginWord({ ...startRun('khana', 'medium'), powerUps: [3, 3, 3, 3] }, word('PANI PURI'), false);
  const lastLife = type(begun, 'BCDEFG');
  const undone = applyPowerUp(lastLife, UNDO, () => 0).run;

  it('plays for an Undo, and the next guess ends it', async () => {
    const hook = await render(view(lastLife));
    await hook.rerender(view(undone));
    expect(undo()).toContain('tint');
    expect(undo()).toContain('floorLadle');
    await hook.rerender(view(guess(undone, 'P').run));
    expect(undo()).toEqual([]);
    expect(stages()).toEqual(['danger']);
  });

  it('does not play for a run that was resumed with a word already undone', async () => {
    await render(view(undone));
    expect(undo()).toEqual([]);
    expect(hiss()).toBe(false);
  });

  it('does not play for the lives won back with the next word, or for a new one', async () => {
    const solved = type(lastLife, 'PANIUR');
    const hook = await render(view(lastLife));
    await hook.rerender(view(solved));
    expect(undo()).toEqual([]);
    await hook.rerender(view(beginWord(continueRun(solved), word('CHAI'), false)));
    expect(undo()).toEqual([]);
    expect(hiss()).toBe(false);
  });

  it('gives way to the blast on the next wrong guess', async () => {
    const hook = await render(view(lastLife));
    await hook.rerender(view(undone));
    await hook.rerender(view(type(undone, 'HJ')));
    expect(undo()).toEqual([]);
    expect(tree()).toContain('khana-fail-');
  });
});
