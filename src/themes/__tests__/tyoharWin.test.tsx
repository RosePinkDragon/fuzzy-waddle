/** #227: a solved word frees the Tyohar hero, on the movement of design/source/TyoharUndoWin, with five bursts. */
/// <reference types="node" />
import { act, render, screen } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';
import Svg from 'react-native-svg';

import { rescue } from '@/copy/strings';
import { word } from '@/game/__tests__/helpers';
import { SOLVED_PAUSE_MS } from '@/game/config';
import { lifeMarks } from '@/game/difficulty';
import { applyPowerUp, REVEAL } from '@/game/powerUps';
import { beginWord, continueRun, guess, startRun, type RunState } from '@/game/run';
import { GameView } from '@/screens/GameView';
import { cancelled, derivedUpdaters, sharedValueSets } from '../../../__mocks__/react-native-reanimated';
import { splitParts } from '../../../scripts/lib/portScenes';

import { MOTION } from '../motion';
import type { Drawn } from '../scenes/hero/stages';
import { poseOf, type ChannelTrack, type Stop } from '../scenes/hero/tracks';
import { burstFrame, KINDS, ROCKET_COLORS, ROCKET_FRAMES, rocketFrame, rocketY, WIN_BURSTS } from '../scenes/tyohar/fireworks';
import { TyoharGame } from '../scenes/tyohar/TyoharGame';
import { windowOf, winTracks } from '../scenes/tyohar/TyoharWin';
import { THEMES } from '../themes';
import { shapesOf, visible } from './storyboard';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
let mockReduced = false;
jest.mock('@/lib/reducedMotion', () => ({
  reducedMotion: { get: () => mockReduced, subscribe: () => () => {} },
}));
jest.mock('react-native-reanimated', () => jest.requireActual('./storyboard').heldReanimated());
const { Tick, held: mockClock } = jest.requireMock('react-native-reanimated');
jest.setTimeout(30000);

const source = (name: string) => fs.readFileSync(path.resolve(__dirname, `../../../design/source/${name}.dc.html`), 'utf8');

const type = (run: RunState, letters: string) => [...letters].reduce((r, l) => guess(r, l).run, run);
const begun = beginWord({ ...startRun('tyohar', 'medium'), powerUps: [3, 3, 3, 3] }, word('PATAKHA'), false);
/** Lives left: 6 calm, 4 uneasy, 2 danger, 1 last life. */
const FROM: Record<Drawn, RunState> = {
  calm: type(begun, 'B'),
  uneasy: type(begun, 'BCD'),
  danger: type(begun, 'BCDEF'),
  lastLife: type(begun, 'BCDEFG'),
};
const STAGES = Object.keys(FROM) as Drawn[];
/** What is mounted once the beat is over. */
const ENDS = ['anaar', 'heroLand', 'monkeyJump', 'petals', 'shadow', 'shell'];
const solve = (run: RunState) => type(run, 'PATKH');

const view = (run: RunState) => (
  <GameView
    theme={THEMES.tyohar}
    run={run}
    mode="run"
    runMode="classic"
    onPress={jest.fn()}
    onPower={jest.fn()}
    powerEnabled={[false, false, false, false]}
    onBack={jest.fn()}
  />
);

const tree = () => JSON.stringify(screen.toJSON());
const ids = (pattern: RegExp) => [...new Set([...tree().matchAll(pattern)].map((m) => m[1]))].sort();
/** The win's mounted pictures. */
const win = () => ids(/"tyohar-win-(\w+)"/g);
const stages = () => ids(/"tyohar-hero-(calm|uneasy|danger|lastLife)"/g);
const launchers = () => ids(/"firework-(0|1)"/g);
const bursts = () => ids(/"firework-win-(\d+)"/g);
const count = (node: unknown): number => {
  if (!node || typeof node !== 'object') return 0;
  if (Array.isArray(node)) return node.reduce((sum: number, n) => sum + count(n), 0);
  const { type: name, children } = node as { type: string; children: unknown[] | null };
  return (/^RNSVG(Path|Rect|Circle|Ellipse)$/.test(name) ? 1 : 0) + count(children);
};
const shapes = () => count(screen.toJSON());
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
/** Runs out the beat, one of its cuts at a time. */
const play = async (ms: number = MOTION.winBeatMs) => {
  for (let at = 0; at < ms; at += 10) await wait(10);
};
type Set = { kind?: string; duration?: number; to?: number; animation?: Set };
/** The lengths of the beat's own plain timings: the launchers' runs have a callback. */
const timings = () =>
  (sharedValueSets as Set[])
    .map((v) => (v?.kind === 'delay' ? v.animation! : v))
    .flatMap((v) => (v?.kind === 'timing' && !('callback' in v) ? [v.duration] : []));
const FRAME = MOTION.fireworkFrameMs;
const burstMs = WIN_BURSTS.map((b) => b.atMs + [22, 30, 24][b.kind] * FRAME);

beforeEach(() => {
  mockReduced = false;
  mockClock.at = undefined;
  sharedValueSets.length = 0;
  cancelled.length = 0;
  derivedUpdaters.length = 0;
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

describe("Tyohar's win on the game screen", () => {
  it.each(STAGES)('plays for a word solved from %s, and nothing of it stays for the next one', async (from) => {
    const run = FROM[from];
    const hook = await render(view(run));
    expect([win(), bursts(), launchers()]).toEqual([[], [], ['0', '1']]);
    sharedValueSets.length = 0;
    await hook.rerender(view(solve(run)));
    // The stages make way: one hero and one monkey.
    expect(stages()).toEqual([]);
    expect(win()).toEqual(expect.arrayContaining(['bomb', 'monkeyBefore', 'heroTied']));
    expect(win().includes('spark')).toBe(from !== 'calm');
    expect(win().includes('tint')).toBe(from === 'lastLife');
    expect(bursts()).toEqual(['300', '420', '540', '680', '800']);
    expect(timings().sort((a, b) => a! - b!)).toEqual([MOTION.winBeatMs, ...burstMs].sort((a, b) => a - b));
    expect(screen.getByLabelText(rescue.freePicture)).toBeTruthy();

    await play(500);
    expect(win()).toContain('heroLeap');
    await play(600);
    // Gone art is unmounted.
    expect(win()).toEqual(ENDS);

    sharedValueSets.length = 0;
    await hook.rerender(view(beginWord(continueRun(solve(run)), word('HOLI'), false)));
    expect([win(), bursts()]).toEqual([[], []]);
    expect(stages()).toHaveLength(1);
    expect(screen.queryByLabelText(rescue.freePicture)).toBeNull();
    // The launchers start afresh.
    expect(launchers()).toEqual(['0', '1']);
    expect((sharedValueSets as Set[]).filter((v) => typeof v === 'object' && 'callback' in v!)).toHaveLength(2);
  });

  it('stops both launchers as the word is solved, so only the five bursts go up', async () => {
    const hook = await render(view(FROM.uneasy));
    type Clock = { get: () => unknown; set: (frame: number) => void };
    const clocks = (derivedUpdaters as { __closure: object }[]).flatMap((update) =>
      (Object.values(update.__closure) as Clock[]).filter((v) => (v?.get?.() as Set | undefined)?.kind === 'timing'),
    );
    expect(clocks).toHaveLength(2);
    // Both waiting for their next rocket.
    clocks.forEach((at) => at.set(-20));
    await hook.rerender(view(solve(FROM.uneasy)));
    expect(clocks.map((at) => at.get())).toEqual([-13, -13]);
  });

  it('plays for Phuljhadi solving a word with no wrong guess', async () => {
    const almost = type(begun, 'PATK');
    const solved = applyPowerUp(almost, REVEAL, () => 0).run;
    expect(solved.status).toBe('solved');
    const hook = await render(view(almost));
    await hook.rerender(view(solved));
    expect(win()).toContain('heroTied');
    expect(bursts()).toHaveLength(5);
  });

  it('keeps one diya lit and 1 LEFT on the sign through a win from the last life', async () => {
    const hook = await render(view(FROM.lastLife));
    await hook.rerender(view(solve(FROM.lastLife)));
    await play();
    expect(screen.getByText('1 LEFT')).toBeTruthy();
    expect(ids(/"diya-flame-(\d)"/g)).toHaveLength(1);
  });

  it('ends inside the solved pause', () => {
    expect(MOTION.winBeatMs).toBeLessThanOrEqual(SOLVED_PAUSE_MS);
  });

  it('cancels the bursts and puts out the launchers when the screen is left mid-beat', async () => {
    const hook = await render(view(FROM.uneasy));
    await hook.rerender(view(solve(FROM.uneasy)));
    await wait(200);
    cancelled.length = 0;
    await hook.unmount();
    // Two launchers, five bursts and the beat's clock at least.
    expect(cancelled.length).toBeGreaterThanOrEqual(8);
  });

  it('clears its own timers when the art goes mid-beat', async () => {
    const hook = await render(art('uneasy', false));
    const { setTimeout: set, clearTimeout: clear } = global;
    /** Timers set from here on that have neither run nor been cleared. */
    const live = new Set<unknown>();
    global.setTimeout = ((run: () => void, ms: number) => {
      const id: unknown = set(() => (live.delete(id), run()), ms);
      live.add(id);
      return id;
    }) as typeof setTimeout;
    global.clearTimeout = ((id: ReturnType<typeof setTimeout>) => (live.delete(id), clear(id))) as typeof clearTimeout;
    try {
      await hook.rerender(art('uneasy', true));
      await wait(200);
      // The cuts still to come.
      expect(live.size).toBeGreaterThan(3);
      await hook.unmount();
      expect(live.size).toBe(0);
    } finally {
      Object.assign(global, { setTimeout: set, clearTimeout: clear });
    }
  });

  it.each(STAGES)('shows its end, still, on a run reopened as solved from %s', async (from) => {
    await render(view(solve(FROM[from])));
    expect(timings()).toEqual([]);
    // The win's picture, not him back on the bomb.
    expect(stages()).toEqual([]);
    expect(win()).toEqual(ENDS);
    expect([launchers(), bursts()]).toEqual([[], []]);
    expect(screen.getByLabelText(rescue.freePicture)).toBeTruthy();
    // The five bursts stand in the sky.
    const sky = JSON.stringify(screen.getByTestId('scene-sky', { includeHiddenElements: true }).children);
    expect(sky.match(/translate|"matrix"/g)).toHaveLength(WIN_BURSTS.length);
    const mounted = shapes();
    await play();
    expect([shapes(), timings()]).toEqual([mounted, []]);
  });

  it.each(STAGES)('fades from %s straight to the last frame under reduce motion', async (from) => {
    mockReduced = true;
    const hook = await render(view(FROM[from]));
    sharedValueSets.length = 0;
    await hook.rerender(view(solve(FROM[from])));
    // The scene's crossfade, and the sky's two.
    expect(timings()).toEqual([150, 150, 150]);
    expect(win()).not.toContain('heroLeap');
    expect(win()).not.toContain('ropes');
    expect([launchers(), bursts()]).toEqual([[], []]);
    expect(tree()).toContain('firework-won');
    // The start is kept a moment past the fade, for a clock that runs behind.
    await play(MOTION.reducedFadeMs);
    expect(win()).toContain('heroTied');
    await play(MOTION.winUnmountLagMs);
    expect(win()).toEqual(ENDS);
    const mounted = shapes();
    await play();
    expect(shapes()).toBe(mounted);
  });

  // Android draws every mounted shape each frame, the hidden ones too.
  it.each(STAGES)('from %s redraws no more than 135 shapes, and 95 as it ends', async (from) => {
    const hook = await render(view(FROM[from]));
    await hook.rerender(view(solve(FROM[from])));
    // The game art alone: the backdrop and the fireworks have their own layers.
    const scene = () => count(screen.getByLabelText(rescue.freePicture).children);
    let most = scene();
    for (let ms = 0; ms < MOTION.winBeatMs; ms += 10) {
      await wait(10);
      most = Math.max(most, scene());
    }
    expect(most).toBeLessThanOrEqual(135);
    expect(scene()).toBeGreaterThan(70);
    expect(scene()).toBeLessThanOrEqual(95);
  });
});

/** The game art as `from` is solved. `tick` draws posed parts again. */
const art = (from: Drawn, solved: boolean, tick = 0) => {
  const lost = FROM[from].livesLost;
  const facts = { openTiles: 0, totalTiles: 7, livesLost: lost, maxLives: 7, solved };
  return (
    <Tick.Provider value={tick}>
      <Svg>
        <TyoharGame
          marks={lifeMarks('medium', lost, 7)}
          stage={from}
          animate={false}
          facts={facts}
          moment={{ undos: 0, undone: false, solvedFrom: solved ? { ...facts, solved: false } : undefined }}
        />
      </Svg>
    </Tick.Provider>
  );
};

/** Only the win's pictures, in the order they are drawn. */
const casts = (node: unknown, out: unknown[] = []): unknown[] => {
  if (Array.isArray(node)) node.forEach((n) => casts(n, out));
  else if (node && typeof node === 'object') {
    const { props, children } = node as { props: Record<string, unknown>; children: unknown[] | null };
    if (/^tyohar-win-\w+-cast$/.test(String(props.testID))) out.push(node);
    else casts(children ?? [], out);
  }
  return out;
};

/** A storyboard frame's parts, without those the app draws live. */
const frameOf = (label: string) => {
  const body = new RegExp(`<svg[^>]*aria-label="${label}"[^>]*>([\\s\\S]*?)</svg>`).exec(source('TyoharUndoWin'))![1];
  return splitParts(body).parts as Record<string, string>;
};
const LIVE = ['backdrop', 'sky', 'fireworks', 'lamps', 'street', 'string', 'diyas'];

/** Draws `from` solved with the timers at `timer` ms and the animation clock at `clock` ms. */
async function at(from: Drawn, timer: number, clock = timer) {
  mockClock.at = 0;
  const hook = await render(art(from, false));
  mockClock.at = clock / MOTION.winBeatMs;
  await hook.rerender(art(from, true));
  await play(timer);
  await hook.rerender(art(from, true, 1));
  return hook;
}

/** The win's pictures that show something, by name. */
const onShow = () =>
  casts(screen.toJSON())
    .filter((cast) => visible(cast).length > 0)
    .map((cast) => /^tyohar-win-(\w+)-cast$/.exec((cast as { props: { testID: string } }).props.testID)![1]);

describe('the win with the clock behind the timers', () => {
  // A timer fires on time, but the animation clock starts a frame or more late. Sampled around the snap and
  // the landing.
  it.each(STAGES)('always shows him from %s, as he snaps free and as he lands', async (from) => {
    const late = from === 'lastLife' ? 60 : 0;
    for (const change of [160, 520]) {
      for (let ms = change + late; ms <= change + late + 60; ms += 10) {
        const hook = await at(from, ms, ms - 50);
        expect([ms, onShow().filter((name) => name.startsWith('hero'))]).toEqual([ms, [expect.any(String)]]);
        await hook.unmount();
        jest.clearAllTimers();
      }
    }
  });

  it.each([
    ['uneasy', 380, false],
    ['lastLife', 440, false],
    ['uneasy', 40, true],
  ] as const)('never draws the open bomb\'s shadow over the bomb, from %s at %i ms (reduce motion %s)', async (from, ms, reduced) => {
    mockReduced = reduced;
    await at(from, ms);
    const drawnShapes = visible(casts(screen.toJSON())).map((s) => s.what);
    const bomb = drawnShapes.indexOf('    232 154 25  ');
    const shadows = drawnShapes.flatMap((what, i) => (what === '    232 179  31 3.6' ? [i] : []));
    expect(bomb).toBeGreaterThan(-1);
    expect(shadows.length).toBeGreaterThan(0);
    expect(Math.max(...shadows)).toBeLessThan(bomb);
  });
});

describe('the win as designed', () => {
  const approved = JSON.parse(/<!-- motion values\s*([\s\S]*?)-->/.exec(source('TyoharStageMotion'))![1]);
  const EASES: Record<string, Stop[2]> = { s: 'step', l: undefined, i: 'in', o: 'out', e: 'inOut' };
  interface Value {
    move: string;
    pivot: [number, number];
    [channel: string]: unknown;
  }
  const trackOf = (value: Value): ChannelTrack => ({
    pivot: value.pivot,
    channels: Object.fromEntries(
      ['o', 'x', 'y', 'r'].flatMap((k) =>
        value[k] ? [[k, (value[k] as [number, number, string][]).map(([at, v, e]): Stop => [at, v, EASES[e]])]] : [],
      ),
    ),
  });

  it.each([
    ['win', 'uneasy'],
    ['winFromLastLife', 'lastLife'],
  ] as const)('moves %s as approved, millisecond for millisecond', (key, from) => {
    const tracks = winTracks(from);
    // The shadow has no track: it stays.
    const values = (approved[key] as Value[]).filter((v) => v.move !== 'bombShadow');
    expect(Object.keys(tracks).sort()).toEqual(values.map((v) => v.move).sort());
    for (const value of values) {
      const own = tracks[value.move];
      for (let t = 0; t <= MOTION.winBeatMs; t++) {
        const [got, want] = [poseOf(own, t), poseOf(trackOf(value), t)];
        const off = (['x', 'y', 'r', 'o'] as const).filter((k) => Math.abs(got[k] - want[k]) > 0.051);
        expect([value.move, t, off]).toEqual([value.move, t, []]);
      }
      if (value.r) expect([value.move, own.pivot]).toEqual([value.move, value.pivot]);
    }
  });

  it('knows when each part is first on show and gone', () => {
    const tracks = winTracks('uneasy');
    expect(windowOf(tracks.anaar)).toEqual([480, Infinity]);
    expect(windowOf(tracks.heroLeap)).toEqual([160, 520]);
    expect(windowOf(tracks.fuse)).toEqual([0, 460]);
  });

  it.each([
    ['uneasy', 'Tyohar win frame at 120 ms', 120],
    ['uneasy', 'Tyohar win frame at 260 ms', 260],
    ['uneasy', 'Tyohar win frame at 1000 ms', 1000],
    ['lastLife', 'Tyohar last-life win frame at 0 ms', 0],
    ['lastLife', 'Tyohar last-life win frame at 270 ms', 270],
    ['lastLife', 'Tyohar last-life win frame at 1000 ms', 1000],
  ] as const)('from %s is the "%s", shape for shape', async (from, label, ms) => {
    await at(from, ms);
    const want = shapesOf(
      Object.entries(frameOf(label))
        .filter(([part]) => !LIVE.includes(part))
        .map(([, markup]) => markup)
        .join(''),
    );
    let got = visible(casts(screen.toJSON()));
    expect(want.length).toBeGreaterThan(20);
    // The app moves one spark along the fuse; the last-life frames draw theirs where it is.
    if (from === 'lastLife' && ms === 0) {
      const spark = shapesOf(frameOf(label).spark);
      const start = want.findIndex((s) => s.what === spark[0].what);
      const ported = got.slice(start, start + spark.length);
      expect(ported.map((s) => s.at.slice(4))).toEqual(spark.map(() => [200 - 112, 124 - 178.5]));
      got = [...got.slice(0, start), ...got.slice(start + spark.length)];
      want.splice(start, spark.length);
    }
    expect(got.map((s) => s.what)).toEqual(want.map((s) => s.what));
    // The mockups round a pose to a tenth.
    expect(got.filter((s, i) => s.at.some((v, j) => Math.abs(v - want[i].at[j]) > (j < 4 ? 0.002 : 0.3)))).toEqual([]);
    // Nothing changes size.
    expect(got.filter(({ at: [a, b, c, d] }) => Math.abs(Math.hypot(a, b) - Math.hypot(c, d)) > 1e-9)).toEqual([]);
  });

  it.each([120, 260, 1000])('has the fireworks of the storyboard at %i ms, shape for shape', (ms) => {
    const markup = frameOf(`Tyohar win frame at ${ms} ms`).fireworks;
    const want = markup
      .split('<g transform="translate(')
      .slice(1)
      .map((group) => {
        const [, x, y] = /^(\d+) (\d+)/.exec(group)!;
        return [Number(x), Number(y), [...group.matchAll(/d="([^"]*)" fill="([^"]*)"/g)].map((m) => [m[1], m[2]])];
      });
    const got = WIN_BURSTS.map(({ kind, x, y, atMs }) => {
      const n = Math.floor((ms - atMs) / FRAME);
      const paths = n < 0 ? rocketFrame(n + ROCKET_FRAMES) : burstFrame(kind, n);
      const colors = n < 0 ? ROCKET_COLORS : KINDS[kind].colors;
      return [x, n < 0 ? rocketY(y, n) : y, paths.flatMap((d, i) => (d ? [[d, colors[i]]] : []))];
    });
    expect(got).toEqual(want);
  });

  it('sends up the five approved bursts', () => {
    const names = ['peony', 'willow', 'crackle'];
    expect(WIN_BURSTS.map((b) => [names[b.kind], b.x, b.y, b.atMs])).toEqual(approved.fireworks.shows.win);
  });
});
