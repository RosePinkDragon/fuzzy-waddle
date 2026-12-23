/** #215: Safar's fall and ghost, the flop picture, and the zoom that stops for it. */
/// <reference types="node" />
import { act, render, screen } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';
import { Fragment } from 'react';
import { Platform } from 'react-native';
import Svg from 'react-native-svg';

import { themeCopy } from '@/copy/strings';
import { word } from '@/game/__tests__/helpers';
import type { DangerStage } from '@/game/danger';
import { lifeMarks } from '@/game/difficulty';
import { beginWord, startRun } from '@/game/run';
import type { Beat } from '@/hooks/useBeat';
import { GameView } from '@/screens/GameView';
import * as reanimated from '../../../__mocks__/react-native-reanimated';
import { animatedPropsResults, animatedPropsUpdaters, cancelled, sharedValueSets } from '../../../__mocks__/react-native-reanimated';

import { MOTION, SAFAR_FALL_TIMES } from '../motion';
import { poseOf, Tracked, warpAt, warpTracks } from '../scenes/hero/tracks';
import { Still } from '../scenes/move';
import * as P from '../scenes/ported';
import { FALL_LAYERS, SafarFail, type Layer } from '../scenes/safar/SafarFail';
import { THEMES } from '../themes';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
let mockReduced = false;
jest.mock('@/lib/reducedMotion', () => ({
  reducedMotion: { get: () => mockReduced, subscribe: () => () => {} },
}));

const FALL_MS = MOTION.safarFailBeatMs;
type Slot = keyof typeof FALL_LAYERS;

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
const numbers = (s: string) => (s.match(/-?\d*\.?\d+/g) ?? []).map(Number).join(' ');
const geometry = (props: Record<string, unknown>) =>
  typeof props.d === 'string'
    ? numbers(props.d)
    : ['x', 'y', 'width', 'height', 'cx', 'cy', 'r', 'rx', 'ry'].map((k) => (props[k] === undefined ? '' : Number(props[k]))).join(' ');

/** The shapes on show in a rendered tree: those with no group around them painted out. */
function visible(node: unknown, at = IDENTITY, out: Shape[] = []): Shape[] {
  if (Array.isArray(node)) node.forEach((n) => visible(n, at, out));
  if (!node || typeof node !== 'object' || Array.isArray(node)) return out;
  const { type, props, children } = node as Node;
  if (props.fillOpacity === 0) return out;
  // The `Svg`'s own group only fits the art to its box.
  const here = Array.isArray(props.matrix) ? times(at, props.matrix as Matrix) : at;
  if (/^RNSVG(Path|Rect|Circle|Ellipse)$/.test(type)) out.push({ what: geometry(props), at: here });
  (children ?? []).forEach((c) => visible(c, here, out));
  return out;
}

const source = (name: string) => fs.readFileSync(path.resolve(__dirname, `../../../design/source/${name}.dc.html`), 'utf8');
const svgs = (name: string, height: number) =>
  [...source(name).matchAll(new RegExp(`<svg[^>]*viewBox="0 0 366 ${height}"[^>]*aria-label="([^"]*)"[^>]*>([\\s\\S]*?)</svg>`, 'g'))].map(
    ([, label, body]) => ({ label, body }),
  );

function transformOf(text: string): Matrix {
  let m = IDENTITY;
  for (const [, op, args] of text.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const [a, b = op === 'scale' ? a : 0] = args.trim().split(/[\s,]+/).map(Number);
    if (op === 'translate') m = times(m, [1, 0, 0, 1, a, b]);
    else if (op === 'scale') m = times(m, [a, 0, 0, b, 0, 0]);
    else if (op === 'rotate') {
      const [turn, x = 0, y = 0] = args.trim().split(/[\s,]+/).map(Number);
      const cos = Math.cos((turn * Math.PI) / 180);
      const sin = Math.sin((turn * Math.PI) / 180);
      m = times(times(times(m, [1, 0, 0, 1, x, y]), [cos, sin, -sin, cos, 0, 0]), [1, 0, 0, 1, -x, -y]);
    } else throw new Error(`Unexpected transform ${op}`);
  }
  return m;
}

/** A mockup's shapes in drawing order, without the `data-part`s named in `skip`. */
function mockupShapes(body: string, skip: readonly string[] = []): Shape[] {
  const out: Shape[] = [];
  const open: { at: Matrix; skipped: boolean }[] = [{ at: IDENTITY, skipped: false }];
  for (const [, closing, tag, attrs, selfClosing] of body.matchAll(/<(\/)?([a-z]+)([^>]*?)(\/)?>/g)) {
    if (closing) {
      if (tag === 'g') open.pop();
      continue;
    }
    const a = Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, v]));
    const top = open[open.length - 1];
    const at = a.transform ? times(top.at, transformOf(a.transform)) : top.at;
    const skipped = top.skipped || skip.includes(a['data-part']);
    if (tag === 'g') {
      if (!selfClosing) open.push({ at, skipped });
      continue;
    }
    if (skipped) continue;
    const props = tag === 'polygon' ? { d: a.points } : a.d ? { d: a.d } : a;
    out.push({ what: geometry(props), at });
  }
  return out;
}

/**
 * The same shapes, in the same order, in the same places. The mockups round a pose to a tenth, which at the
 * end of a long arm is a fifth of a unit.
 */
function expectSame(got: Shape[], want: Shape[]) {
  expect(got.map((s) => s.what)).toEqual(want.map((s) => s.what));
  const off = got.filter((s, i) => s.at.some((v, j) => Math.abs(v - want[i].at[j]) > (j < 4 ? 0.002 : 0.3)));
  expect(off).toEqual([]);
}

const layers = Object.entries(FALL_LAYERS) as [Slot, Layer][];
const tracksOf = (slot: Slot): Layer['tracks'] => FALL_LAYERS[slot].tracks;

/**
 * The fall as the storyboard has it `t` ms in: every layer at its tracks' poses, in drawing order, with the keys
 * moved back to the storyboard's clock (#236). The sheet's table stretches every part of it, so none is lost.
 */
const layersAt = (t: number) => (
  <Svg>
    {layers.map(([slot, { Art, tracks }]) => (
      <Fragment key={slot}>
        <Tracked
          Art={Art}
          tracks={warpTracks(tracks, SAFAR_FALL_TIMES.map(([old, now]) => [now, old] as const))}
          time={t}
          from={0}
          to={2}
          ms={FALL_MS}
          Still={Still}
        />
        {/* The goat's body, which the fall draws plain over the friends. */}
        {slot === 'friends' && <P.SafarCalmGoatScene />}
      </Fragment>
    ))}
  </Svg>
);

/** The storyboard's times. Each is shown at its new time, `W(t)` (#236). */
const FRAMES = [0, 130, 320, 620, 990, 1200];
const W = (t: number) => warpAt(SAFAR_FALL_TIMES, t);
/** Parts of a storyboard frame that the stages' valley and clouds draw, not the fall. */
const BEHIND = ['backdrop', 'valley', 'lowcloud'];
/** The flags and posts are the stages' own, drawn between the fall's layers. */
const STAGES = [...BEHIND, 'flags', 'posts'];
/** A frame without the planks that have left the bottom of the scene, which the app hides. */
const inView = (body: string) => body.replace(/<g transform="translate\([\d.]+ 215\.0\)[^>]*data-move="plank\d">[\s\S]*?<\/g>/g, '');

describe('the fall, frame by frame', () => {
  const frames = svgs('SafarFailBeat', 200);

  it('is as long as the storyboard', () => {
    expect(FRAMES.map((_, i) => frames[i].label.startsWith(`Safar fail frame at ${FRAMES[i]} ms:`))).toEqual(FRAMES.map(() => true));
    expect(W(FRAMES[FRAMES.length - 1])).toBe(FALL_MS);
    for (const [, { tracks }] of layers) {
      for (const track of Object.values(tracks)) {
        const stops = 'keys' in track ? [track.keys.map(([at]) => at)] : Object.values(track.channels).map((c) => c.map(([at]) => at));
        for (const at of stops) {
          expect(at).toEqual([...at].sort((a, b) => a - b));
          expect(Math.max(...at)).toBeLessThanOrEqual(FALL_MS);
        }
      }
    }
  });

  it.each(FRAMES.map((t, i) => [t, i]))('at %i ms is the storyboard frame, shape for shape', async (t, i) => {
    await render(layersAt(t));
    const changing = mockupShapes(inView(frames[i].body), STAGES);
    expect(changing.length).toBeGreaterThan(50);
    expectSame(visible(screen.toJSON()), changing);
  });
});

const beat = (animate: boolean, reduced = false) => (
  <Svg>
    <SafarFail animate={animate} reduced={reduced} flags={<P.SafarCalmFlagsScene />} />
  </Svg>
);
const scene = (stage: DangerStage, animate = false) => {
  const Scene = THEMES.safar.scenes.Game;
  return (
    <Svg>
      <Scene marks={lifeMarks('medium', 0)} stage={stage} animate={animate} />
    </Svg>
  );
};

/** The fall's mounted groups, as `slot-cast` or `slot-end`. */
const mounted = () => [...new Set([...JSON.stringify(screen.toJSON()).matchAll(/"safar-fall-(\w+-(?:cast|end))"/g)].map((m) => m[1]))];

interface Recorded {
  kind: string;
  ms?: number;
  duration?: number;
  animation?: Recorded;
}
const animations = () => sharedValueSets.filter((v): v is Recorded => typeof v === 'object');

describe('the fall as it plays', () => {
  // design/source/SlowerScenes.md (#236): its moments, at their new times.
  it('keeps the sheet\'s moments: eyes shut at 802, the bag caught at 1172, dust from 1380 and the ghost from 1480', () => {
    const on = (slot: Slot, name: string, t: number) => poseOf(tracksOf(slot)[name], t).o;
    expect([on('heroRun', 'hero', 801), on('heroDrop', 'hero', 801), on('heroRun', 'hero', 802), on('heroDrop', 'hero', 802)]).toEqual([1, 0, 0, 1]);
    expect([on('bagFly', 'bag', 1171), on('bagCaught', 'bag', 1172)]).toEqual([1, 1]);
    expect([on('dust', 'dust', 1380), on('dust', 'dust', 1500) > 0, on('dust', 'dust', 1673)]).toEqual([0, true, 0]);
    expect([on('ghost', 'ghost', 1479), on('ghost', 'ghost', 1480), poseOf(tracksOf('ghost').ghost, 2000).y]).toEqual([0, 1, 0]);
  });

  it('runs once, over the whole Safar hold, on the same valley and train', async () => {
    const hook = await render(scene('lastLife'));
    clear();
    await hook.rerender(scene('out', true));
    expect(animations().filter((a) => a.kind === 'timing' && a.duration === FALL_MS)).toHaveLength(1);
    expect(mounted()).toEqual(layers.map(([slot]) => `${slot}-cast`));
    // The valley's clock runs on, and the train is not stopped.
    expect(animations().flatMap((a) => (a.kind === 'repeat' ? [a.animation!.duration] : []))).not.toContain(MOTION.valleyLoopMs);
  });

  it('is gone with the next word', async () => {
    const hook = await render(scene('lastLife'));
    await hook.rerender(scene('out', true));
    await hook.rerender(scene('calm'));
    expect(mounted()).toEqual([]);
  });

  // The owner's rule: he falls and his ghost rises, and nothing zooms.
  it.each([0, 0.1, 0.25, 0.4, 0.55, 0.75, 0.9, 1])('only shifts, turns and fades at %f of the way', async (phase) => {
    jest.spyOn(reanimated, 'withTiming').mockReturnValue(phase as never);
    jest.spyOn(reanimated, 'withRepeat').mockReturnValue(phase as never);
    const hook = await render(scene('lastLife'));
    await hook.rerender(scene('out', true));
    animatedPropsResults.length = 0;
    const all = animatedPropsUpdaters.map((update) => (update as () => { matrix?: Matrix })()).flatMap((m) => (m.matrix ? [m.matrix] : []));
    expect(all.length).toBeGreaterThan(20);
    for (const [a, b, c, d] of all) {
      expect(a * a + b * b).toBeCloseTo(1);
      expect(c).toBeCloseTo(-b);
      expect(d).toBeCloseTo(a);
    }
  });

  // A group with a paint of its own shows it whatever the group around it says.
  it('never puts a part that fades inside another that does', async () => {
    const hook = await render(scene('lastLife'));
    await hook.rerender(scene('out', true));
    const casts = nodes(screen.toJSON()).filter((n) => /^safar-fall-\w+-cast$/.test(String(n.props.testID)));
    expect(casts).toHaveLength(layers.length);
    let painted = 0;
    for (const cast of casts) {
      for (const part of nodes(cast).slice(1).filter((n) => n.props.fillOpacity !== undefined)) {
        painted++;
        expect(nodes(part).slice(1).filter((n) => n.props.fillOpacity !== undefined)).toEqual([]);
      }
    }
    expect(painted).toBeGreaterThan(10);
  });

  it('shows one goat, one rope and one bag at a time, and him until he is out of sight', () => {
    const shown = (slots: Slot[], t: number) =>
      slots.filter((slot) => Object.values(tracksOf(slot)).some((track) => poseOf(track, t).o === 1)).length;
    for (let t = 0; t <= FALL_MS; t += 5) {
      const heads = (['goatPulls', 'goatStares'] as const).filter((slot) => poseOf(tracksOf(slot).goatHead, t).o === 1);
      expect([t, heads.length]).toEqual([t, 1]);
      expect([t, shown(['railHeld', 'railSnapped', 'railHanging'], t)]).toEqual([t, 1]);
      expect([t, shown(['heroHang', 'bagFly', 'bagCaught'], t)]).toEqual([t, 1]);
      const hero = (['heroHang', 'heroRun', 'heroDrop'] as const).filter((slot) => poseOf(tracksOf(slot).hero, t).o === 1);
      expect([t, hero.length]).toEqual([t, t < W(770) ? 1 : 0]);
    }
  });

  // A settled matrix can be dropped on a later commit (`hero/motion`), so nothing may rest moved where it shows.
  it('ends every part as it is drawn, or hidden', () => {
    const still = { x: 0, y: 0, r: 0 };
    for (const [slot, { tracks }] of layers) {
      // His limbs are inside him, and go when he does.
      if (tracks.hero && poseOf(tracks.hero, FALL_MS).o === 0) continue;
      for (const [name, track] of Object.entries(tracks)) {
        const pose = poseOf(track, FALL_MS);
        if (pose.o !== 0) expect([slot, name, pose]).toEqual([slot, name, expect.objectContaining(still)]);
      }
    }
  });

  it('drops him straight: once he is falling only his height changes, and only downwards', () => {
    const { hero } = tracksOf('heroDrop');
    let y = -Infinity;
    for (let t = W(420); t < W(770); t += 10) {
      const pose = poseOf(hero, t);
      expect(pose.x).toBe(0);
      expect(Math.abs(pose.r)).toBeLessThanOrEqual(3);
      expect(pose.y).toBeGreaterThan(y);
      y = pose.y;
    }
    // His raised hands, at 114, end below the scene's 200.
    expect(114 + poseOf(hero, W(770)).y).toBeGreaterThan(200);
  });

  it('under reduce motion holds the first frame, then fades to the last, following no track', async () => {
    mockReduced = true;
    const hook = await render(scene('lastLife'));
    clear();
    await hook.rerender(scene('out', true));
    expect(animations()).toEqual([
      expect.objectContaining({ kind: 'delay', ms: MOTION.failHoldReducedMs, animation: expect.objectContaining({ duration: MOTION.reducedFadeMs }) }),
    ]);
    expect(mounted()).toEqual(layers.flatMap(([slot]) => [`${slot}-cast`, `${slot}-end`]));
    const frames = svgs('SafarFailBeat', 200);
    const half = (suffix: string) =>
      nodes(screen.toJSON())
        .filter((n) => new RegExp(`^safar-fall-\\w+-${suffix}$`).test(String(n.props.testID)))
        .flatMap((n) => visible(n));
    // The goat's body is no layer: it stays solid through the fade.
    expectSame(half('cast'), mockupShapes(frames[0].body, [...STAGES, 'goat']));
    expectSame(half('end'), mockupShapes(inView(frames[5].body), [...STAGES, 'goat']));
  });

  // One picture faded into itself would look see-through half way (#245).
  it.each([
    ['as it falls', false],
    ['under reduce motion', true],
  ])('draws the goat\'s body once, never faded, %s', async (_, reduced) => {
    await render(beat(true, reduced));
    // The body is the one art with his spotted coat.
    const bodies = JSON.stringify(screen.toJSON()).split('M-10 -25h9v3h-3v3h-6z').length - 1;
    expect(bodies).toBe(1);
  });

  // Android draws every mounted shape each frame, the hidden ones too.
  it('mounts no more than about 320 shapes', async () => {
    await render(beat(true));
    const count = nodes(screen.toJSON()).filter((n) => /^RNSVG(Path|Rect|Circle|Ellipse|Line)$/.test(n.type)).length;
    expect(count).toBeGreaterThan(200);
    expect(count).toBeLessThanOrEqual(320);
  });
});

describe('a lost run, still', () => {
  it('is the last frame, flags and posts too, with nothing animated', async () => {
    await render(beat(false));
    expectSame(visible(screen.toJSON()), mockupShapes(inView(svgs('SafarFailBeat', 200)[5].body), BEHIND));
    expect(animations()).toEqual([]);
    expect(animatedPropsResults).toEqual([]);
  });

  // Through the scene, so a run lost before it was reopened never replays the fall.
  it('is that frame on the game scene too, with no fall to play', async () => {
    await render(scene('out', false));
    expectSame(visible(screen.toJSON()), mockupShapes(inView(svgs('SafarFailBeat', 200)[5].body), ['backdrop']));
    expect(mounted()).toEqual([]);
    expect(animations().filter((a) => a.duration === FALL_MS)).toEqual([]);
  });

  it('is the flop mockup on the flop screen, shape for shape, with the train parked', async () => {
    const Lose = THEMES.safar.scenes.Lose;
    await render(
      <Svg>
        <Lose />
      </Svg>,
    );
    const [flop] = svgs('SafarFlop', 220);
    // The app draws the whole still gorge, then what moves in it. The mockup interleaves them.
    const sorted = (shapes: Shape[]) => [...shapes].sort((a, b) => `${a.what} ${a.at}`.localeCompare(`${b.what} ${b.at}`));
    expectSame(sorted(visible(screen.toJSON())), sorted(mockupShapes(inView(flop.body))));
    expect(animatedPropsResults).toEqual([]);
    expect(THEMES.safar.scenes.labels.lose).toBe(flop.label);
  });

  it('says so in the approved words, which BRIEF section 5 lists', () => {
    const { flopStamp, flopLine, restart } = themeCopy.safar;
    expect([flopStamp, flopLine, restart]).toEqual(['Pul Toot Gaya!', 'Agli baar bakri se door.', 'Phir se safar']);
    const brief = fs.readFileSync(path.resolve(__dirname, '../../../BRIEF.md'), 'utf8');
    expect(brief).toContain(`| ${flopStamp} | ${flopLine} | ${restart} |`);
    // The stamp stays in the sky, above the ghost.
    expect(THEMES.safar.stamp.loseAtTop).toBe(true);
  });
});

describe('the last-life zoom on web', () => {
  const LAST: Beat = { kind: 'lastLife', n: 1 };
  const view = (theme: typeof THEMES.safar, livesLost: number, last: Beat | null) => {
    const run = beginWord(startRun('safar', 'medium'), word('HAWA MAHAL'), false);
    return (
      <GameView
        theme={theme}
        run={{ ...run, livesLost, status: livesLost === 7 ? 'over' : 'playing' }}
        mode="run"
        runMode="classic"
        onPress={jest.fn()}
        onPower={jest.fn()}
        powerEnabled={[false, false, false, false]}
        onBack={jest.fn()}
        beat={last}
      />
    );
  };
  /** Loses the last two lives one after the other; returns what the fall cancelled and set. */
  async function fallDuringZoom(theme: typeof THEMES.safar) {
    jest.replaceProperty(Platform, 'OS', 'web');
    // The board listens for a physical keyboard on web.
    Object.assign(window, { addEventListener: jest.fn(), removeEventListener: jest.fn() });
    jest.useFakeTimers();
    const hook = await render(view(theme, 5, null));
    await hook.rerender(view(theme, 6, LAST));
    expect(sharedValueSets).toContainEqual(expect.objectContaining({ kind: 'sequence' }));
    await act(async () => void jest.advanceTimersByTime(300));
    clear();
    await hook.rerender(view(theme, 7, { kind: 'fail', n: 2 }));
    return hook;
  }
  /** The scene's zoom is the one shared value that is set to the plain number 1 after it is cancelled. */
  const zoomStopped = () =>
    cancelled.some((value) => (value as { get: () => unknown }).get() === 1 && sharedValueSets.includes(1));

  it('stops at once when the fall starts, and the scene is its own size', async () => {
    const hook = await fallDuringZoom(THEMES.safar);
    expect(zoomStopped()).toBe(true);
    await hook.rerender(view(THEMES.safar, 7, { kind: 'fail', n: 2 }));
    expect(screen.getByTestId('scene-region')).toHaveStyle({ transform: [{ scale: 1 }] });
  });

  it("is left to play out in a theme that doesn't ask for it", async () => {
    await fallDuringZoom(THEMES.filmy);
    expect(THEMES.filmy.scenes.failUnzoomed).toBeUndefined();
    expect(sharedValueSets).not.toContain(1);
  });
});
