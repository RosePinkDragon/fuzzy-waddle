/** #250: a solved Khana word turns the flame off and serves the dal, on the movement of design/source/KhanaUndoWin. */
/// <reference types="node" />
import { act, render, screen } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';
import Svg from 'react-native-svg';

import { cooking } from '@/copy/strings';
import { word } from '@/game/__tests__/helpers';
import { lifeMarks } from '@/game/difficulty';
import { applyPowerUp, REVEAL, UNDO } from '@/game/powerUps';
import { beginWord, continueRun, guess, startRun, type RunState } from '@/game/run';
import { currentRules } from '@/game/runSnapshot';
import { GameView } from '@/screens/GameView';
import { splitParts } from '../../../scripts/lib/portScenes';

import { MOTION } from '../motion';
import type { Drawn } from '../scenes/hero/stages';
import { poseOf, type KeyTrack } from '../scenes/hero/tracks';
import { KhanaGame } from '../scenes/khana/KhanaGame';
import { winTracks } from '../scenes/khana/KhanaWin';
import { THEMES } from '../themes';
import { shapesOf, visible } from './storyboard';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-reanimated', () => jest.requireActual('./storyboard').timelineReanimated());
const { Tick, sets } = jest.requireMock('react-native-reanimated');
jest.setTimeout(60000);
let mockReduced = false;
jest.mock('@/lib/reducedMotion', () => ({
  reducedMotion: { get: () => mockReduced, subscribe: () => () => {} },
}));

const design = jest.requireActual('../../../design/source/KhanaUndoWin.tracks.js');
const source = (name: string) => fs.readFileSync(path.resolve(__dirname, `../../../design/source/${name}.dc.html`), 'utf8');
const svgs = (name: string) =>
  [...source(name).matchAll(/<svg[^>]*aria-label="([^"]*)"[^>]*>([\s\S]*?)<\/svg>/g)].map(([, label, body]) => ({ label, body }));
const partsOf = (markup: string) => splitParts(markup).parts as Record<string, string>;

const STAGES: Drawn[] = ['calm', 'uneasy', 'danger', 'lastLife'];
const STILLS: Record<Drawn, Record<string, string>> = {
  calm: partsOf(svgs('KhanaCalm')[0].body),
  uneasy: partsOf(svgs('KhanaUneasy')[0].body),
  danger: partsOf(svgs('KhanaDanger')[0].body),
  lastLife: partsOf(svgs('KhanaLastLife')[0].body),
};
/** The new art, by part. */
const ART: Record<string, string> = Object.assign({}, ...svgs('KhanaUndoWinArt').map((s) => partsOf(s.body)));

const tree = () => JSON.stringify(screen.toJSON());
const ids = (pattern: RegExp) => [...new Set([...tree().matchAll(pattern)].map((m) => m[1]))].sort();
/** The win's mounted pictures. */
const win = () => ids(/"khana-win-(\w+)-(?:cast|end)"/g);
const stages = () => ids(/"khana-hero-(calm|uneasy|danger|lastLife)"/g);
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
interface Recorded {
  kind?: string;
  duration?: number;
  animation?: Recorded;
}
const timings = () =>
  (sets as Recorded[])
    .map((v) => (v?.kind === 'delay' ? v.animation! : v))
    .flatMap((v) => (v?.kind === 'timing' ? [v.duration] : []));

beforeEach(() => {
  mockReduced = false;
  sets.length = 0;
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

/** The game art as `stage` is solved, on screen (`won`) or as it opens. */
const scene = (stage: Drawn, solved: boolean, tick = 0, won = solved) => (
  <Tick.Provider value={tick}>
    <Svg>
      <KhanaGame
        marks={lifeMarks('medium', 0)}
        stage={stage}
        animate
        facts={{ openTiles: 3, totalTiles: 8, livesLost: 0, maxLives: 7, solved }}
        moment={{ undos: 0, undone: false, ...(won && { solvedFrom: { openTiles: 2, totalTiles: 8, livesLost: 0, maxLives: 7, solved: false } }) }}
      />
    </Svg>
  </Tick.Provider>
);

/** Plays the win from `stage`, and returns what moves it on to a time in ms. */
async function playing(stage: Drawn) {
  const hook = await render(scene(stage, false));
  await hook.rerender(scene(stage, true, 1));
  let at = 0;
  let tick = 1;
  return async (t: number) => {
    await wait(t - at);
    at = t;
    await hook.rerender(scene(stage, true, ++tick));
    return hook;
  };
}

/** A flame is a triangle on the burner's foot. Two of a kind are one path in the storyboard, two in the port. */
const triangles = ({ what }: { what: string }) => {
  const n = what.split(' ');
  const all = n.length % 6 ? [] : Array.from({ length: n.length / 6 }, (_, i) => n.slice(i * 6, i * 6 + 6));
  return all.every((t) => t[1] === '144' && t[5] === '144') ? all.map((t) => t.join(' ')) : [];
};
const isFlame = (s: { what: string }) => triangles(s).length > 0;

describe("Khana's win tracks", () => {
  it.each(STAGES)('are the approved ones from %s', (from) => {
    expect(winTracks(from)).toEqual(design.winTracks(from));
    expect(MOTION.khanaWinBeatMs).toBe(design.WIN_MS);
  });

  const frames = svgs('KhanaUndoWin').flatMap(({ label, body }) => {
    const at = /^Khana win from lastLife at (\d+) ms$/.exec(label)?.[1];
    if (at) return [[Number(at), body] as const];
    return label.startsWith('Khana win last frame:') ? [[MOTION.khanaWinBeatMs as number, body] as const] : [];
  });

  it('has seven storyboard frames', () => expect(frames.map(([t]) => t)).toEqual([300, 700, 1130, 1430, 1780, 2125, 2400]));

  it.each(frames)('at %i ms is the storyboard frame, shape for shape', async (t, body) => {
    await (await playing('lastLife'))(t);
    const { backdrop, tint = '', kitchen, ...front } = partsOf(body);
    expect(backdrop).toBeTruthy();
    // The storyboard puts the tint over the kitchen, unlike the stills.
    const want = shapesOf(tint + kitchen + Object.values(front).join('')).filter((s) => !isFlame(s));
    const got = visible(screen.toJSON()).filter((s) => !isFlame(s));
    expect(want.length).toBeGreaterThan(40);
    expect(got.map((s) => s.what)).toEqual(want.map((s) => s.what));
    // The mockups round a pose, and ease `inOut` a touch differently: a tenth of a degree at the knob.
    expect(got.filter((s, i) => s.at.some((v, j) => Math.abs(v - want[i].at[j]) > (j < 4 ? 0.005 : 0.5)))).toEqual([]);
    const flames = (all: { what: string }[]) => all.flatMap(triangles).sort();
    expect(flames(visible(screen.toJSON()))).toEqual(flames(shapesOf(front.flames ?? '')));
  });

  it('is the picture the last frame says it is', () => {
    const [label] = svgs('KhanaUndoWin').flatMap((s) => (s.label.startsWith('Khana win last frame: ') ? [s.label] : []));
    expect(`Khana win last frame: ${cooking.servedPicture}`).toBe(`${label}.`);
  });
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
const SHAPE = /^RNSVG(Path|Rect|Circle|Ellipse|Line)$/;
const shapes = () => nodes(screen.toJSON()).filter((n) => SHAPE.test(n.type)).length;

/** A shape's geometry, and the paint it is filled with. */
type Painted = [what: string, paint: string];
const what = (s: { what: string }) => s.what;
/** The kitchen's stars and windows blink on a clock of their own, so they are left out. */
const KITCHEN = new Set(shapesOf(STILLS.calm.kitchen).map(what));
const acting = (all: Painted[]) => all.filter(([w]) => !KITCHEN.has(w));

/** What the app shows: a group's own paint beats the paint of the groups around it. */
function inApp(node: unknown, paint = 1, out: Painted[] = []): Painted[] {
  if (Array.isArray(node)) node.forEach((n) => inApp(n, paint, out));
  if (!node || typeof node !== 'object' || Array.isArray(node)) return out;
  const { type, props, children } = node as Node;
  if (props.opacity === 0) return out;
  const own = typeof props.fillOpacity === 'number' ? props.fillOpacity : paint;
  if (SHAPE.test(type) && own > 0.001) out.push([what(visible({ type, props: { ...props, fillOpacity: 1 }, children })[0]), own.toFixed(2)]);
  (children ?? []).forEach((c) => inApp(c, own, out));
  return out;
}

/** What the mockups show at `t` ms: fades inside fades multiply. */
function inMockup(markup: string, tracks: Record<string, KeyTrack>, t: number): Painted[] {
  const out: Painted[] = [];
  const open = [1];
  for (const [tag, closing, name, attrs, selfClosing] of markup.matchAll(/<(\/)?([a-z]+)([^>]*?)(\/)?>/g)) {
    if (closing) {
      if (name === 'g') open.pop();
      continue;
    }
    const move = /data-move="([^"]*)"/.exec(attrs)?.[1];
    const paint = open[open.length - 1] * (move && tracks[move] ? poseOf(tracks[move], t).o : 1);
    if (name === 'g') {
      if (!selfClosing) open.push(paint);
    } else if (paint > 0.001) out.push([what(shapesOf(tag)[0]), paint.toFixed(2)]);
  }
  return out;
}

/** The mockups' art of the win from `from`, in the tracks' drawing order. */
function picture(from: Drawn) {
  const own = STILLS[from];
  const wrapped = (name: string, art = '') => `<g data-move="${name}">${art}</g>`;
  const before = (part: string, art = own[part]) => wrapped(`${part}Before`, art);
  const layer: Record<string, string> = {
    tint: wrapped('tint', own.tint),
    splats: before('splats'),
    cat: before('cat'),
    catWait: ART.catWait,
    catEat: ART.catEat,
    thali: STILLS.calm.thali.replace(/^/, from === 'lastLife' || from === 'danger' || own.thali ? '' : '<g></g>'),
    flames: before('flames', from === 'uneasy' ? STILLS.calm.flames : own.flames),
    knobOff: ART.knobOff,
    steam: before('steam'),
    dal: before('dal'),
    potSteam: ART.potSteam,
    cookerCalm: ART.cookerCalm,
    cooker: before('cooker'),
    potOpen: ART.potOpen,
    lidOff: ART.lidOff,
    hiss: ART.hiss,
    effects: before('effects'),
    floorLadle: own.floorLadle ?? '',
    hero: before('hero'),
    heroHob: ART.heroHob,
    heroServe: ART.heroServe,
    heroEat: ART.heroEat,
    catKatori: ART.catKatori,
  };
  expect(Object.keys(layer)).toEqual(design.ORDER);
  const [tint, ...rest] = Object.values(layer);
  return tint + STILLS.calm.kitchen + rest.join('');
}

describe("Khana's win as it plays", () => {
  // Nested fades don't multiply in the app: a part left uncut shows after the part around it has gone.
  it.each(STAGES)('shows from %s what the mockups show, every 5 ms', async (from) => {
    const art = picture(from);
    const tracks = design.winTracks(from);
    const at = await playing(from);
    for (let t = 0; t <= MOTION.khanaWinBeatMs; t += 5) {
      await at(t);
      expect([t, acting(inApp(screen.toJSON()))]).toEqual([t, acting(inMockup(art, tracks, t))]);
    }
  });

  it.each(STAGES)('plays for a word solved from %s, in the stage’s place', async (from) => {
    const hook = await render(scene(from, false));
    sets.length = 0;
    await hook.rerender(scene(from, true));
    expect(stages()).toEqual([]);
    expect(win()).toEqual(expect.arrayContaining(['heroBefore', 'heroHob', 'heroServe', 'heroEat', 'catKatori', 'lidOff']));
    expect(win().includes('floorLadle')).toBe(from === 'lastLife');
    // A thali on its hook is drawn plain.
    expect(win().includes('thali')).toBe(from === 'danger' || from === 'lastLife');
    expect(timings()).toEqual([MOTION.khanaWinBeatMs]);
    await hook.rerender(scene('calm', false));
    expect(win()).toEqual([]);
    expect(stages()).toEqual(['calm']);
  });

  it.each(STAGES)('shows its end, still, on a run reopened as solved from %s', async (from) => {
    await render(scene(from, true, 0, false));
    expect(timings()).toEqual([]);
    expect(stages()).toEqual([]);
    expect(acting(inApp(screen.toJSON()))).toEqual(acting(inMockup(picture(from), design.winTracks(from), MOTION.khanaWinBeatMs)));
  });

  it.each(STAGES)('fades from %s straight to the last frame under reduce motion', async (from) => {
    mockReduced = true;
    const hook = await render(scene(from, false));
    sets.length = 0;
    await hook.rerender(scene(from, true, 1));
    expect(timings()).toEqual([MOTION.reducedFadeMs]);
    await wait(MOTION.reducedFadeMs);
    await hook.rerender(scene(from, true, 2));
    expect(acting(inApp(screen.toJSON()))).toEqual(acting(inMockup(picture(from), design.winTracks(from), MOTION.khanaWinBeatMs)));
  });

  it('only shifts, turns and fades: nothing changes size', async () => {
    const size = ({ at: [a, b, c, d] }: { at: number[] }) => Math.abs(a * d - b * c).toFixed(3);
    const drawnSizes = new Set(
      ['KhanaCalm', 'KhanaUneasy', 'KhanaDanger', 'KhanaLastLife', 'KhanaUndoWinArt'].flatMap((name) => shapesOf(source(name)).map(size)),
    );
    const at = await playing('lastLife');
    for (let t = 100; t <= MOTION.khanaWinBeatMs; t += 100) {
      await at(t);
      expect([t, visible(screen.toJSON()).filter((s) => !drawnSizes.has(size(s)))]).toEqual([t, []]);
    }
  });

  // All of it stays mounted, and Android draws every mounted shape each frame.
  it.each(STAGES)('mounts no more than 300 shapes from %s', async (from) => {
    const at = await playing(from);
    await at(1000);
    expect(shapes()).toBeGreaterThan(150);
    expect(shapes()).toBeLessThanOrEqual(300);
  });
});

describe('a solved word on the Khana game screen', () => {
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
  const solve = (run: RunState) => type(run, 'PANIUR');

  it('plays the win, names the picture and is gone with the next word', async () => {
    const lastLife = type(begun, 'BCDEFG');
    const hook = await render(view(lastLife));
    await hook.rerender(view(solve(lastLife)));
    expect(win()).toContain('heroHob');
    expect(screen.getByLabelText(cooking.servedPicture)).toBeTruthy();
    expect(screen.getByText('1 LEFT')).toBeTruthy();
    await hook.rerender(view(beginWord(continueRun(solve(lastLife)), word('CHAI'), false)));
    expect(win()).toEqual([]);
    expect(stages()).toHaveLength(1);
    expect(screen.queryByLabelText(cooking.servedPicture)).toBeNull();
  });

  it('plays for Window Seat solving a word, and takes over from an Undo still playing', async () => {
    const almost = type(begun, 'PANIUBC');
    const hook = await render(view(almost));
    const undone = applyPowerUp(almost, UNDO, () => 0).run;
    await hook.rerender(view(undone));
    const solved = applyPowerUp(undone, REVEAL, () => 0).run;
    expect(solved.status).toBe('solved');
    await hook.rerender(view(solved));
    expect(tree()).not.toContain('khana-undo');
    expect(tree()).not.toContain('khana-hiss');
    expect(win()).toContain('heroHob');
  });
});
