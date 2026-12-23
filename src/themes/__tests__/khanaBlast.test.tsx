/** #249: Khana's cooker blast and ghost, and the flop picture. */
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
import { sharedValueSets } from '../../../__mocks__/react-native-reanimated';
import { splitParts } from '../../../scripts/lib/portScenes';

import { MOTION } from '../motion';
import { poseOf, type ChannelTrack, type Stop } from '../scenes/hero/tracks';
import { BLOW_LAYERS, type Layer } from '../scenes/khana/KhanaFail';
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

const BEAT_MS = MOTION.khanaFailBeatMs;
/** When the stage's dal, steam and shake lines have come to rest, and the blast's take over. */
const RESTED_MS = MOTION.khanaFailRestMs + MOTION.winUnmountLagMs;
afterEach(() => jest.useRealTimers());
beforeEach(() => {
  mockReduced = false;
  mockClock.at = undefined;
  sharedValueSets.length = 0;
});

const source = (name: string) => fs.readFileSync(path.resolve(__dirname, `../../../design/source/${name}.dc.html`), 'utf8');
const svgs = (name: string) =>
  [...source(name).matchAll(/<svg[^>]*viewBox="0 -?\d+ 366 \d+"[^>]*aria-label="([^"]*)"[^>]*>([\s\S]*?)<\/svg>/g)].map(
    ([, label, body]) => ({ label, body }),
  );
/** A frame's shapes without the parts in `skip`. The still kitchen wall is the `Backdrop`, drawn apart. */
const without = (body: string, skip: readonly string[]) =>
  Object.entries(splitParts(body).parts as Record<string, string>)
    .filter(([part]) => !skip.includes(part))
    .map(([, markup]) => markup)
    .join('');

type Shapes = ReturnType<typeof visible>;
/** The same shapes in the same places. The mockups round a pose to a tenth. */
function expectSame(got: Shapes, want: Shapes) {
  expect(got.map((s) => s.what)).toEqual(want.map((s) => s.what));
  expect(got.filter((s, i) => s.at.some((v, j) => Math.abs(v - want[i].at[j]) > (j < 4 ? 0.002 : 0.3)))).toEqual([]);
}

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
/** The blast's mounted groups, as `slot-cast` or `slot-end`. */
const mounted = () => [...new Set([...JSON.stringify(screen.toJSON()).matchAll(/"khana-fail-(\w+-(?:cast|end))"/g)].map((m) => m[1]))];

interface Recorded {
  kind: string;
  ms?: number;
  duration?: number;
  animation?: Recorded;
}
const animations = () => sharedValueSets.filter((v): v is Recorded => typeof v === 'object');
const beats = () => animations().filter((a) => a.kind === 'timing' && a.duration === BEAT_MS);

const scene = (stage: DangerStage, animate = false) => {
  const Scene = THEMES.khana.scenes.Game;
  return (
    <Svg>
      <Scene marks={lifeMarks('medium', stage === 'out' ? 7 : 6, 7)} stage={stage} animate={animate} />
    </Svg>
  );
};

const layers = Object.entries(BLOW_LAYERS) as [string, Layer][];
const slots = layers.map(([slot]) => slot);
const tracks = Object.fromEntries(layers.flatMap(([, l]) => Object.entries(l.tracks)));

interface Value {
  part: string;
  move: string;
  pivot: [number, number];
  o?: [number, number, string][];
  x?: [number, number, string][];
  y?: [number, number, string][];
  r?: [number, number, string][];
}
const SHEET: { failMs: number; bangMs: number; reducedMotion: { holdFirstMs: number; fadeMs: number }; fail: Value[] } = JSON.parse(
  /<!-- motion values\s*([\s\S]*?)-->/.exec(source('KhanaFailBeat'))![1],
);
const EASES = { s: 'step', l: undefined, i: 'in', o: 'out', e: 'inOut' } as const;
const trackOf = ({ pivot, o, x, y, r }: Value): ChannelTrack => ({
  pivot,
  channels: Object.fromEntries(
    Object.entries({ o, x, y, r }).flatMap(([k, stops]) =>
      stops ? [[k, stops.map(([at, v, e]): Stop => [at, v, EASES[e as keyof typeof EASES]])]] : [],
    ),
  ),
});
const TIMES = Array.from({ length: BEAT_MS + 1 }, (_, t) => t);

describe('the blast tracks', () => {
  it('are the approved ones, part for part, in drawing order, millisecond for millisecond', () => {
    expect(layers.flatMap(([, l]) => Object.keys(l.tracks))).toEqual(SHEET.fail.map((v) => v.move));
    for (const value of SHEET.fail) {
      const own = tracks[value.move];
      for (const t of TIMES) {
        const want = poseOf(trackOf(value), t);
        const got = poseOf(own, t);
        const off = (['x', 'y', 'r', 'o'] as const).filter((k) => Math.abs(got[k] - want[k]) > 1e-6);
        expect([value.move, t, off]).toEqual([value.move, t, []]);
      }
      if (value.r) expect([value.move, own.pivot]).toEqual([value.move, value.pivot]);
    }
    expect([SHEET.failMs, SHEET.reducedMotion.holdFirstMs, SHEET.reducedMotion.fadeMs]).toEqual([
      BEAT_MS,
      MOTION.failHoldReducedMs,
      MOTION.reducedFadeMs,
    ]);
  });

  // Faded one by one, the fire would close in on itself, which reads as a zoom.
  it('fade the three layers of the burst as one', () => {
    for (const t of TIMES) {
      const shown = ['burstOuter', 'burstMid', 'burstCore'].map((name) => poseOf(tracks[name], t).o);
      expect([t, new Set(shown).size]).toEqual([t, 1]);
    }
    expect([SHEET.bangMs, 700, 900, 1100].map((t) => poseOf(tracks.burstCore, t).o)).toEqual([1, 1, 0.5, 0]);
  });

  // A settled matrix can be dropped on a later commit (`hero/motion`), so nothing may rest moved where it shows.
  it('end every part as it is drawn, or hidden', () => {
    for (const [name, track] of Object.entries(tracks)) {
      const pose = poseOf(track, BEAT_MS);
      if (pose.o !== 0) expect([name, pose]).toEqual([name, expect.objectContaining({ x: 0, y: 0, r: 0 })]);
    }
  });
});

const FRAMES = [0, 400, 720, 1300, 1600, 2000];

describe('the blast as it plays', () => {
  const frames = svgs('KhanaFailBeat');
  /** The shapes on show `t` ms into the blast, as played from the last life. */
  const playing = async (t: number) => {
    mockClock.at = t / BEAT_MS;
    jest.useFakeTimers();
    const at = (tick: number, stage: DangerStage, animate: boolean) => <Tick.Provider value={tick}>{scene(stage, animate)}</Tick.Provider>;
    const hook = await render(at(0, 'lastLife', false));
    await hook.rerender(at(1, 'out', true));
    // By then the blast's own dal, steam and shake lines have taken over from the stage's.
    await act(async () => void jest.advanceTimersByTime(Math.max(t, RESTED_MS)));
    // Once more, now that the beat's clock is set.
    await hook.rerender(at(2, 'out', true));
    return visible(screen.toJSON());
  };
  /** Until the ceiling's dal has come down into the picture, it waits out of sight above it. */
  const inView = (shapes: Shapes, t: number, ceiling: string) => (t < 540 ? shapes.filter((s) => s.what !== ceiling) : shapes);
  const [ceiling] = shapesOf((splitParts(frames[5].body).parts as Record<string, string>).ceiling).map((s) => s.what);

  it.each(FRAMES.slice(1).map((t) => [t, FRAMES.indexOf(t)]))('at %i ms is the storyboard frame, shape for shape', async (t, i) => {
    expect(frames[i].label.startsWith(`Khana fail frame at ${t} ms:`)).toBe(true);
    const got = await playing(t);
    const want = shapesOf(without(frames[i].body, ['backdrop']));
    expect(want.length).toBeGreaterThan(50);
    expectSame(inView(got, t, ceiling), want);
  });

  // The first frame draws the flames of the last life's still, which the mockup merges: they are compared apart.
  it('at 0 ms is the storyboard frame, with the flames of the last life', async () => {
    const got = await playing(0);
    const flames = shapesOf((splitParts(svgs('KhanaLastLife')[0].body).parts as Record<string, string>).flames);
    const isFlame = new Set(flames.map((s) => s.what));
    expect(got.filter((s) => isFlame.has(s.what))).toHaveLength(flames.length);
    expectSame(
      inView(got.filter((s) => !isFlame.has(s.what)), 0, ceiling),
      shapesOf(without(frames[0].body, ['backdrop', 'flames'])),
    );
    const subpaths = (markup: string) => [...markup.matchAll(/ d="([^"]*)"/g)].flatMap((m) => m[1].split(/(?=M)/)).sort();
    expect(subpaths((splitParts(svgs('KhanaLastLife')[0].body).parts as Record<string, string>).flames)).toEqual(
      subpaths((splitParts(frames[0].body).parts as Record<string, string>).flames),
    );
  });

  // `out` draws as the last life does until the blast, so a memo that can't tell them apart would never play it.
  it('runs once over the whole Khana hold, from the last life, in place of the stage', async () => {
    const hook = await render(scene('lastLife'));
    sharedValueSets.length = 0;
    await hook.rerender(scene('out', true));
    expect(beats()).toHaveLength(1);
    expect(mounted()).toEqual(slots.map((slot) => `${slot}-cast`));
    expect(JSON.stringify(screen.toJSON())).not.toContain('khana-hero-');
    // The kitchen's clock runs on, and no stage loop starts.
    expect(animations().filter((a) => a.kind === 'repeat')).toEqual([]);
  });

  // UX on #249: the loops would snap to full in one frame.
  it("lets the last life's dal, steam and shake lines come to rest before the blast's take over", async () => {
    jest.useFakeTimers();
    const hook = await render(scene('lastLife'));
    const stageParts = () => ['steam', 'dal', 'effects'].map((s) => screen.queryByTestId(`khana-${s}-lastLife`));
    const before = stageParts();
    expect(before.every(Boolean)).toBe(true);
    sharedValueSets.length = 0;
    await hook.rerender(scene('out', true));
    // The same clock runs on, and its loops die down.
    expect(stageParts().every(Boolean)).toBe(true);
    expect(animations().filter((a) => a.kind === 'timing' && a.duration === MOTION.khanaFailRestMs)).toHaveLength(1);
    expect(animations().filter((a) => a.kind === 'repeat')).toEqual([]);
    const blasts = () => nodes(screen.toJSON()).filter((n) => n.props.opacity === 0 && n.type === 'RNSVGGroup');
    expect(blasts()).toHaveLength(3);
    // The blast's own are untouched until long after.
    expect(RESTED_MS).toBeLessThan(SHEET.bangMs);
    await act(async () => void jest.advanceTimersByTime(RESTED_MS));
    expect(stageParts()).toEqual([null, null, null]);
    expect(blasts()).toEqual([]);
  });

  it('gives way to a calm stage with the next run', async () => {
    const hook = await render(scene('lastLife'));
    await hook.rerender(scene('out', true));
    await hook.rerender(scene('calm'));
    expect(mounted()).toEqual([]);
    expect(JSON.stringify(screen.toJSON())).toContain('khana-hero-calm');
  });

  // A group with a paint of its own shows it whatever the group around it says.
  it('never puts a part that fades inside another that does, or gives its shapes paint of their own', async () => {
    const hook = await render(scene('lastLife'));
    await hook.rerender(scene('out', true));
    const casts = nodes(screen.toJSON()).filter((n) => /^khana-fail-\w+-cast$/.test(String(n.props.testID)));
    expect(casts).toHaveLength(slots.length);
    let painted = 0;
    for (const cast of casts) {
      for (const part of nodes(cast).slice(1).filter((n) => !SHAPE.test(n.type) && n.props.fillOpacity !== undefined)) {
        painted++;
        const inside = nodes(part).slice(1);
        expect(inside.filter((n) => n.props.fillOpacity !== undefined || n.props.strokeOpacity !== undefined)).toEqual([]);
      }
    }
    expect(painted).toBeGreaterThan(25);
  });

  // Android draws every mounted shape each frame, the hidden ones too.
  it('mounts no more than about 270 shapes', async () => {
    const hook = await render(scene('lastLife'));
    await hook.rerender(scene('out', true));
    const count = nodes(screen.toJSON()).filter((n) => SHAPE.test(n.type)).length;
    expect(count).toBeGreaterThan(180);
    expect(count).toBeLessThanOrEqual(270);
  });

  it('under reduce motion holds the first frame, then fades to the last, never fading what stays', async () => {
    mockReduced = true;
    const hook = await render(scene('lastLife'));
    sharedValueSets.length = 0;
    await hook.rerender(scene('out', true));
    expect(animations()).toEqual([
      expect.objectContaining({
        kind: 'delay',
        ms: MOTION.failHoldReducedMs,
        animation: expect.objectContaining({ duration: MOTION.reducedFadeMs }),
      }),
    ]);
    expect(mounted()).toEqual(slots.flatMap((slot) => [`${slot}-cast`, `${slot}-end`]));
    const faded = (suffix: string) =>
      nodes(screen.toJSON()).filter((n) => new RegExp(`^khana-fail-\\w+-${suffix}$`).test(String(n.props.testID)));
    // A shape and where it sits in its own art: the new splats are the old ones' shape, somewhere else.
    const key = (s: Shapes[number]) => `${s.what} @ ${s.at.map((v) => v.toFixed(1)).join(' ')}`;
    const whats = (suffix: string) => faded(suffix).flatMap((n) => visible(n)).map(key);
    const all = visible(screen.toJSON()).map(key);
    // The kitchen, the last life's splats and the ladle on the floor are drawn once, in neither fade.
    const stays = (splitParts(frames[5].body).parts as Record<string, string>);
    const plain = shapesOf(stays.kitchen + stays.splats + stays.floorLadle).map(key);
    for (const what of new Set(plain)) {
      expect([what, whats('cast').includes(what), whats('end').includes(what)]).toEqual([what, false, false]);
      expect(all.filter((w) => w === what)).toHaveLength(plain.filter((w) => w === what).length);
    }
    const moving = (i: number) => shapesOf(without(frames[i].body, ['backdrop', 'kitchen', 'splats', 'floorLadle', 'flames'])).map(key);
    for (const what of moving(0)) expect(whats('cast')).toContain(what);
    for (const what of moving(5)) expect(whats('end')).toContain(what);
  });

  it('is the last frame, still, on a run that was already lost', async () => {
    await render(scene('out'));
    expect(mounted()).toEqual([]);
    expect(beats()).toEqual([]);
    expectSame(visible(screen.toJSON()), shapesOf(without(frames[5].body, ['backdrop'])));
  });
});

describe('the flop screen', () => {
  const [mockup] = svgs('KhanaFlop');

  it('is the mockup, shape for shape, with nothing animated', async () => {
    const Lose = THEMES.khana.scenes.Lose;
    await render(
      <Svg>
        <Lose />
      </Svg>,
    );
    // The app draws the mockup's viewBox, which starts 20 units up, inside its own 20 units down.
    const want = shapesOf(mockup.body).map((s) => ({ what: s.what, at: [...s.at.slice(0, 5), s.at[5] + 20] }));
    expectSame(visible(screen.toJSON()), want);
    expect(animations()).toEqual([]);
  });

  it('is what the scene and the picture are called once the word is lost', () => {
    expect(THEMES.khana.scenes.labels.lose).toBe(mockup.label);
    expect(THEMES.khana.scenes.gameLabelFor!('out')).toBe(mockup.label);
  });

  it('puts the stamp in the sky, and keeps the zoom off the blast', () => {
    expect(THEMES.khana.stamp.loseAtTop).toBe(true);
    expect(THEMES.khana.scenes.failUnzoomed).toBe(true);
  });
});

describe('the last life lost on the game screen', () => {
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
  const start = () => beginWord(startRun('khana', 'medium'), word('PANI PURI'), false);

  it('plays the blast', async () => {
    const hook = await render(view({ ...start(), livesLost: 6 }));
    expect(mounted()).toEqual([]);
    sharedValueSets.length = 0;
    await hook.rerender(view({ ...start(), livesLost: 7, status: 'over' }));
    expect(beats()).toHaveLength(1);
    expect(mounted()).toEqual(slots.map((slot) => `${slot}-cast`));
  });
});
