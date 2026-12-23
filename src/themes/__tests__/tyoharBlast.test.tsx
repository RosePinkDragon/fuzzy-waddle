/** #225: Tyohar's blast and ghost, the flop picture and its line. */
/// <reference types="node" />
import { render, screen } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';
import Svg from 'react-native-svg';

import { themeCopy } from '@/copy/strings';
import type { DangerStage } from '@/game/danger';
import { lifeMarks, type LifeMark } from '@/game/difficulty';
import { flopLineSize } from '@/screens/FlopView';
import * as reanimated from '../../../__mocks__/react-native-reanimated';
import { animatedPropsResults, animatedPropsUpdaters, sharedValueSets } from '../../../__mocks__/react-native-reanimated';
import { splitParts } from '../../../scripts/lib/portScenes';

import { MOTION, TYOHAR_BLAST_TIMES } from '../motion';
import { poseOf, Tracked, warpAt, warpTracks, type ChannelTrack, type Stop, type Track } from '../scenes/hero/tracks';
import { Still } from '../scenes/move';
import { MOHALLA_LOOPS, FLAME_LOOPS } from '../scenes/tyohar/Mohalla';
import { BLAST_LAYERS, SHELLS_REST_MS, type Layer } from '../scenes/tyohar/TyoharFail';
import { TYOHAR_LOOPS } from '../scenes/tyohar/TyoharGame';
import { THEMES } from '../themes';
import { shapesOf, visible } from './storyboard';

let mockReduced = false;
jest.mock('@/lib/reducedMotion', () => ({
  reducedMotion: { get: () => mockReduced, subscribe: () => () => {} },
}));

const BEAT_MS = MOTION.tyoharFailBeatMs;
const clear = () => {
  sharedValueSets.length = 0;
  animatedPropsResults.length = 0;
  animatedPropsUpdaters.length = 0;
};
beforeEach(() => {
  mockReduced = false;
  clear();
});
afterEach(() => jest.restoreAllMocks());

const source = (name: string) => fs.readFileSync(path.resolve(__dirname, `../../../design/source/${name}.dc.html`), 'utf8');
const svgs = (name: string) =>
  [...source(name).matchAll(/<svg[^>]*viewBox="0 -?\d+ 366 \d+"[^>]*aria-label="([^"]*)"[^>]*>([\s\S]*?)<\/svg>/g)].map(
    ([, label, body]) => ({ label, body }),
  );
/** A frame's shapes without the parts in `skip`. The diyas are drawn live, and the fireworks on their own layer. */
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

const layers = Object.entries(BLAST_LAYERS) as [string, Layer][];

interface Value {
  move: string;
  pivot: [number, number];
  o?: [number, number, string][];
  x?: [number, number, string][];
  y?: [number, number, string][];
  r?: [number, number, string][];
}
const VALUES: Value[] = JSON.parse(/<!-- motion values\s*([\s\S]*?)-->/.exec(source('TyoharStageMotion'))![1]).fail;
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
/** Where the file's old time `t` is played (#236). */
const W = (t: number) => warpAt(TYOHAR_BLAST_TIMES, t);

describe('the blast tracks', () => {
  const tracks = Object.fromEntries(layers.flatMap(([slot, l]) => (slot === 'shellsRest' ? [] : Object.entries(l.tracks))));

  it('are the approved ones, part for part and millisecond for millisecond', () => {
    expect(Object.keys(tracks).sort()).toEqual(VALUES.map((v) => v.move).sort());
    for (const value of VALUES) {
      const own = tracks[value.move];
      const shell = value.move.startsWith('shell');
      for (const t of TIMES) {
        const want = poseOf(warpTracks({ it: trackOf(value) }, TYOHAR_BLAST_TIMES).it, t);
        // The flying shells hand over to the same art at rest.
        if (shell && t >= SHELLS_REST_MS) want.o = 0;
        const got = poseOf(own, t);
        const off = (['x', 'y', 'r', 'o'] as const).filter((k) => Math.abs(got[k] - want[k]) > 1e-6);
        expect([value.move, t, off]).toEqual([value.move, t, []]);
      }
      if (value.r) expect([value.move, own.pivot]).toEqual([value.move, value.pivot]);
    }
  });

  it('bang at 320, have him out of the top by 814, drop him 860 to 1480, and raise the ghost 1512 to 1952', () => {
    expect([MOTION.tyoharFailBangMs, W(130), MOTION.tyoharFailSparksGoneMs, W(640)]).toEqual([320, 320, 1114, 1114]);
    expect(SHELLS_REST_MS).toBe(W(700));
    const on = (move: string, t: number) => poseOf(tracks[move], t).o;
    expect([on('bomb', W(130) - 1), on('bomb', W(130)), on('bang', W(130))]).toEqual([1, 0, 1]);
    expect([on('heroUp', W(455) - 1), on('heroUp', W(455)), on('heroFall', W(480)), on('heroFall', W(872))]).toEqual([1, 0, 1, 0]);
    expect([on('ghost', W(890) - 1), on('ghost', W(890))]).toEqual([0, 1]);
    expect(poseOf(tracks.ghost, W(1170))).toEqual({ x: poseOf(tracks.ghost, W(1170)).x, y: 0, r: 0, o: 1 });
    for (let t = W(480), y = -Infinity; t <= W(870); t += 10) {
      const pose = poseOf(tracks.heroFall, t);
      expect(pose.x).toBe(0);
      expect(pose.y).toBeGreaterThan(y);
      y = pose.y;
    }
  });

  // A settled matrix can be dropped on a later commit (`hero/motion`), so nothing may rest moved where it shows.
  it('end every part as it is drawn, or hidden', () => {
    for (const [slot, { tracks: own }] of layers) {
      for (const [name, track] of Object.entries(own)) {
        const pose = poseOf(track, BEAT_MS);
        if (pose.o !== 0) expect([slot, name, pose]).toEqual([slot, name, expect.objectContaining({ x: 0, y: 0, r: 0 })]);
      }
    }
  });
});

const FRAMES = [0, 200, 400, 700, 930, 1200];
const LIVE = ['backdrop', 'sky', 'fireworks', 'diyas'];

/** The blast as the storyboard has it `t` ms in: the keys moved back to its clock (#236). */
const layersAt = (t: number) => (
  <Svg>
    {layers.map(([slot, { Art, tracks }]) => (
      <Tracked
        key={slot}
        Art={Art}
        tracks={warpTracks(tracks as Record<string, Track>, TYOHAR_BLAST_TIMES.map(([old, now]) => [now, old] as const))}
        time={t}
        from={0}
        to={2}
        ms={BEAT_MS}
        Still={Still}
      />
    ))}
  </Svg>
);

describe('the blast, frame by frame', () => {
  const frames = svgs('TyoharFailBeat');

  it.each(FRAMES.map((t, i) => [t, i]))('at %i ms is the storyboard frame, shape for shape', async (t, i) => {
    expect(frames[i].label.startsWith(`Tyohar fail frame at ${t} ms:`)).toBe(true);
    await render(layersAt(t));
    const want = shapesOf(without(frames[i].body, LIVE));
    expect(want.length).toBeGreaterThan(40);
    expectSame(visible(screen.toJSON()), want);
  });
});

const scene = (stage: DangerStage, animate = false, marks = lifeMarks('medium', stage === 'out' ? 7 : 6, 7)) => {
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
  if (Array.isArray(node)) return node.flatMap(nodes);
  const n = node as Node;
  return [n, ...(n.children ?? []).flatMap(nodes)];
};
/** The blast's mounted groups, as `slot-cast` or `slot-end`. */
const mounted = () => [...new Set([...JSON.stringify(screen.toJSON()).matchAll(/"tyohar-fail-(\w+-(?:cast|end))"/g)].map((m) => m[1]))];

interface Recorded {
  kind: string;
  ms?: number;
  duration?: number;
  animation?: Recorded;
}
const animations = () => sharedValueSets.filter((v): v is Recorded => typeof v === 'object');
const repeats = () => animations().flatMap((a) => (a.kind === 'repeat' ? [a.animation!.duration] : []));
const beats = () => animations().filter((a) => a.kind === 'timing' && a.duration === BEAT_MS);
/** The d of every path on show. */
const paths = () => visible(screen.toJSON()).map((s) => s.what);

describe('the blast as it plays', () => {
  it('runs once over the whole Tyohar hold, in place of the stage, on the same mohalla clock', async () => {
    const hook = await render(scene('lastLife'));
    clear();
    await hook.rerender(scene('out', true));
    expect(beats()).toHaveLength(1);
    expect(mounted()).toEqual(layers.map(([slot]) => `${slot}-cast`));
    expect(JSON.stringify(screen.toJSON())).not.toContain('tyohar-hero-');
    expect(repeats()).toEqual([]);
  });

  it('is gone with the next word', async () => {
    const hook = await render(scene('lastLife'));
    await hook.rerender(scene('out', true));
    await hook.rerender(scene('calm', false, lifeMarks('medium', 0, 7)));
    expect(mounted()).toEqual([]);
    expect(JSON.stringify(screen.toJSON())).toContain('tyohar-hero-calm');
  });

  // The owner's rule: nothing grows or shrinks.
  it.each([0, 0.1, 0.25, 0.4, 0.55, 0.75, 0.9, 1])('only shifts, turns and fades at %f of the way', async (phase) => {
    jest.spyOn(reanimated, 'withTiming').mockReturnValue(phase as never);
    jest.spyOn(reanimated, 'withRepeat').mockReturnValue(phase as never);
    const hook = await render(scene('lastLife'));
    await hook.rerender(scene('out', true));
    const all = animatedPropsUpdaters.map((update) => (update as () => { matrix?: number[] })()).flatMap((m) => (m.matrix ? [m.matrix] : []));
    expect(all.length).toBeGreaterThan(30);
    for (const [a, b, c, d] of all) {
      expect(a * a + b * b).toBeCloseTo(1);
      expect(c).toBeCloseTo(-b);
      expect(d).toBeCloseTo(a);
    }
  });

  it('has no size change in any loop either', () => {
    const loops = [MOHALLA_LOOPS, FLAME_LOOPS, ...Object.values(TYOHAR_LOOPS).map((s) => s.parts)].flatMap(Object.values);
    expect(loops.length).toBeGreaterThan(40);
    expect(loops.filter((l) => 'scale' in l || 'stretch' in l)).toEqual([]);
  });

  // A group with a paint of its own shows it whatever the group around it says, so the lights would stay on.
  it('never puts a part that fades inside another that does', async () => {
    const hook = await render(scene('lastLife'));
    await hook.rerender(scene('out', true));
    const casts = nodes(screen.toJSON()).filter((n) => /^tyohar-fail-\w+-cast$/.test(String(n.props.testID)));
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

  it('under reduce motion holds the first frame 300 ms, then fades to the last in 150', async () => {
    mockReduced = true;
    const hook = await render(scene('lastLife'));
    clear();
    await hook.rerender(scene('out', true));
    expect(animations()).toEqual([
      expect.objectContaining({ kind: 'delay', ms: 300, animation: expect.objectContaining({ duration: 150 }) }),
    ]);
    expect(mounted()).toEqual(layers.flatMap(([slot]) => [`${slot}-cast`, `${slot}-end`]));
  });

  it('is the last frame, still, on a run that was already lost', async () => {
    await render(scene('out'));
    expect(mounted()).toEqual([]);
    expect(beats()).toEqual([]);
    const want = shapesOf(without(svgs('TyoharFailBeat')[5].body, LIVE)).map((s) => s.what);
    // The stars, then the last frame; the diyas are drawn live among it.
    const shown = paths();
    for (const what of want) expect(shown).toContain(what);
    expect(shown.length).toBeLessThan(want.length + 12);
  });

  // A locked bowl sets its own paint, so a copy in a layer that fades would still show (a Hard challenge).
  it.each([
    ['playing', false, true],
    ['under reduce motion', true, true],
    ['reopened', false, false],
  ])('draws the locked bowls once, outside what fades, %s', async (_, reduced, animate) => {
    mockReduced = reduced;
    const hook = await render(scene('lastLife', false, lifeMarks('hard', 4)));
    await hook.rerender(scene('out', animate, lifeMarks('hard', 5)));
    const all = nodes(screen.toJSON());
    expect(all.filter((n) => n.props.testID === 'diya-locked')).toHaveLength(1);
    const faded = all.filter((n) => /^tyohar-fail-\w+-(cast|end)$/.test(String(n.props.testID))).flatMap(nodes);
    expect(faded.filter((n) => n.props.testID === 'diya-locked')).toEqual([]);
    expect(bowls('diya-locked')).toBe(4);
    expect(bowls('diya-used')).toBeGreaterThanOrEqual(5);
  });

  // Android draws every mounted shape each frame, the hidden ones too.
  it('mounts no more than about 250 shapes', async () => {
    await render(scene('lastLife'));
    await screen.rerender(scene('out', true));
    const count = nodes(screen.toJSON()).filter((n) => /^RNSVG(Path|Rect|Circle|Ellipse|Line)$/.test(n.type)).length;
    expect(count).toBeGreaterThan(120);
    expect(count).toBeLessThanOrEqual(250);
  });
});

const flop = (marks?: LifeMark[]) => {
  const Lose = THEMES.tyohar.scenes.Lose;
  return (
    <Svg>
      <Lose marks={marks} />
    </Svg>
  );
};
/** The mounted nodes that aren't painted out. */
const onShow = (node: unknown): Node[] => {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(onShow);
  const n = node as Node;
  return n.props.fillOpacity === 0 ? [] : [n, ...(n.children ?? []).flatMap(onShow)];
};
const bowls = (id: string) =>
  onShow(screen.toJSON())
    .filter((n) => n.props.testID === id)
    .reduce((sum, n) => sum + [...String(n.props.d).matchAll(/M/g)].length, 0);

describe('the flop screen', () => {
  it('is the mockup, shape for shape, with nothing animated', async () => {
    await render(flop());
    const [mockup] = svgs('TyoharFlop');
    const got = visible(screen.toJSON());
    const want = shapesOf(mockup.body.replace(/<g data-part="diyas">[\s\S]*?(?=<g data-part="night">)/, ''));
    const diyas = got.length - want.length;
    expect(diyas).toBe(2);
    // The app draws the headroom inside its own 20 units down.
    const down = want.map((s) => ({ what: s.what, at: [...s.at.slice(0, 5), s.at[5] + 20] }));
    for (const shape of down) expect(got.map((s) => s.what)).toContain(shape.what);
    expect(animatedPropsResults).toEqual([]);
    expect(THEMES.tyohar.scenes.labels.lose).toBe(mockup.label);
  });

  it('shows the diyas the game did: seven after a run, nine after a challenge', async () => {
    await render(flop(lifeMarks('medium', 7, 7)));
    expect([bowls('diya-used'), bowls('diya-locked'), bowls('diya-lit')]).toEqual([7, 0, 0]);
    await screen.rerender(flop(lifeMarks('hard', 5)));
    expect([bowls('diya-used'), bowls('diya-locked'), bowls('diya-lit')]).toEqual([5, 4, 0]);
  });

  it('says the approved line, which BRIEF section 5 lists, under a stamp in the sky', () => {
    const { flopStamp, flopLine, restart } = themeCopy.tyohar;
    expect([flopStamp, flopLine, restart]).toEqual(['Light Chali Gayi!', 'Bandar ne apni Diwali bana li.', 'Diye phir jalao']);
    const brief = fs.readFileSync(path.resolve(__dirname, '../../../BRIEF.md'), 'utf8');
    expect(brief).toContain(`| ${flopStamp} | ${flopLine} | ${restart} |`);
    expect(THEMES.tyohar.stamp.loseAtTop).toBe(true);
  });

  // 390 and 360 wide leave 366 and 336 for the line.
  it.each([
    [366, 24],
    [406, 24],
    [336, 22],
  ])('sets the line for %i units of width at %i', (width, size) => {
    expect(flopLineSize(THEMES.tyohar, width)).toBe(size);
  });

  it('leaves every other theme at 26, and keeps the zoom off the blast', () => {
    for (const id of ['filmy', 'khana', 'safar', 'cricket'] as const) {
      expect(flopLineSize(THEMES[id], 366)).toBe(26);
      expect(flopLineSize(THEMES[id], 336)).toBe(26);
    }
    expect(THEMES.tyohar.scenes.failUnzoomed).toBe(true);
  });
});
