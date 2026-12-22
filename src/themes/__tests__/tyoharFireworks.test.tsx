/** #224: Tyohar's fireworks: the approved flipbook, two launchers on the UI thread, and stills under reduce motion. */
/// <reference types="node" />
import { act, render, screen } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';
import { Profiler } from 'react';
import Svg from 'react-native-svg';

import { word } from '@/game/__tests__/helpers';
import { beginWord, guess, startRun } from '@/game/run';
import { GameView } from '@/screens/GameView';

import {
  animatedPropsUpdaters,
  cancelled,
  derivedUpdaters,
  ReduceMotion,
  sharedValueSets,
} from '../../../__mocks__/react-native-reanimated';
import { MOTION } from '../motion';
import {
  burstFrame,
  CRACKLE,
  KINDS,
  LAUNCH_Y,
  PEONY,
  ROCKET_COLORS,
  ROCKET_FRAMES,
  rocketFrame,
  rocketY,
  SITES,
  STILL_BURSTS,
  WILLOW,
} from '../scenes/tyohar/fireworks';
import { painted } from '../scenes/tyohar/Fireworks';
import { THEMES } from '../themes';
import type { SkyProps } from '../types';

let mockReduced = false;
const mockListeners = new Set<() => void>();
jest.mock('@/lib/reducedMotion', () => ({
  reducedMotion: {
    get: () => mockReduced,
    subscribe: (listener: () => void) => {
      mockListeners.add(listener);
      return () => mockListeners.delete(listener);
    },
  },
}));
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.setTimeout(30000);
const setReduced = (reduced: boolean) =>
  act(async () => {
    mockReduced = reduced;
    mockListeners.forEach((listener) => listener());
  });

beforeEach(() => {
  mockReduced = false;
  sharedValueSets.length = 0;
  animatedPropsUpdaters.length = 0;
  derivedUpdaters.length = 0;
  cancelled.length = 0;
});
afterEach(() => {
  jest.restoreAllMocks();
});

const source = (name: string) => fs.readFileSync(path.resolve(__dirname, `../../../design/source/${name}.dc.html`), 'utf8');
const APPROVED = JSON.parse(/<!-- motion values\s*([\s\S]*?)-->/.exec(source('TyoharStageMotion'))![1]).fireworks;
const NAMES = ['peony', 'willow', 'crackle'] as const;

/** A mockup's fireworks: where each is, and its non-empty paths as `[d, fill]`. */
const fireworksIn = (markup: string) =>
  markup
    .split('<g transform="translate(')
    .slice(1)
    .map((group) => {
      const [, x, y, body] = /^(-?\d+) (-?\d+)\)">((?:<path [^>]*><\/path>)*)/.exec(group)!;
      return { x: Number(x), y: Number(y), paths: [...body.matchAll(/d="([^"]*)" fill="([^"]*)"/g)].map((m) => [m[1], m[2]]) };
    });
const burst = (kind: number, n: number) => burstFrame(kind, n).flatMap((d, i) => (d ? [[d, KINDS[kind].colors[i]]] : []));
const rocket = (n: number) => rocketFrame(n).map((d, i) => [d, ROCKET_COLORS[i]]);

describe('the firework recipe', () => {
  it('has the approved numbers', () => {
    expect(MOTION.fireworkFrameMs).toBe(APPROVED.frameMs);
    expect([MOTION.fireworkGapMinMs, MOTION.fireworkGapMaxMs]).toEqual(APPROVED.gapMs);
    expect([ROCKET_FRAMES, LAUNCH_Y]).toEqual([APPROVED.rocketFrames, APPROVED.launchY]);
    expect(SITES).toEqual(APPROVED.sites);
    NAMES.forEach((name, kind) => {
      const { N, R, g, T, cols, rings } = APPROVED.kinds[name];
      expect(KINDS[kind]).toEqual({ frames: N, reach: R, fall: g, tail: T, colors: cols, rings });
    });
    expect(KINDS.map((k) => k.frames)).toEqual([22, 30, 24]);
  });

  // The sheet shows six frames of each kind: a rocket and five of the burst.
  it('draws every frame of the approved sheet, shape for shape', () => {
    const sheet = source('TyoharFireworks');
    const tiles = [...sheet.matchAll(/data-part="fireworks">([\s\S]*?)<\/svg><\/div><span>(-?\d+) ms/g)];
    expect(tiles).toHaveLength(18);
    tiles.forEach(([, markup, ms], i) => {
      const kind = [PEONY, WILLOW, CRACKLE][Math.floor(i / 6)];
      const n = Number(ms) / MOTION.fireworkFrameMs;
      const [shot] = fireworksIn(markup);
      const spot = shot.x === 152 ? [152, 74] : shot.x === 46 ? [46, 62] : [326, 60];
      expect([ms, shot.y, shot.paths]).toEqual([ms, n < 0 ? rocketY(spot[1], n) : spot[1], n < 0 ? rocket(n + ROCKET_FRAMES) : burst(kind, n)]);
    });
  });

  it('keeps to whole 2-unit pixels and ends empty-handed', () => {
    KINDS.forEach((kind, k) => {
      let shapes = 0;
      for (let n = 0; n < kind.frames; n++) {
        const paths = burstFrame(k, n);
        for (const [, x, y] of paths.join('').matchAll(/M(-?\d+) (-?\d+)/g)) {
          shapes++;
          expect([Math.abs(Number(x) % 2), Math.abs(Number(y) % 2)]).toEqual([1, 1]);
        }
      }
      expect(shapes).toBeGreaterThan(500);
      // Most sparks have gone out by the last frame.
      const count = (n: number) => [...burstFrame(k, n).join('').matchAll(/M/g)].length;
      expect(count(kind.frames - 1)).toBeLessThan(count(Math.floor(kind.frames / 2)) / 4);
    });
  });
});

const Sky = THEMES.tyohar.scenes.Sky!;
const sky = (props: SkyProps = {}) => (
  <Svg>
    <Sky {...props} />
  </Svg>
);
const BANG = { stage: 'out', animate: true } as const;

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
const pathNodes = () => nodes(screen.toJSON()).filter((n) => n.type === 'RNSVGPath');

interface Pass {
  to: number;
  duration: number;
  reduceMotion: ReduceMotion;
  easing: (t: number) => number;
  callback: (finished?: boolean) => void;
}
const isPass = (v: unknown): v is Pass => typeof v === 'object' && v !== null && 'callback' in v;
/** Every launch so far, oldest first: its wait, spot and kind (the sets made just before its run of frames). */
const launches = () =>
  sharedValueSets.flatMap((v, i) => {
    if (!isPass(v)) return [];
    const [kind, site, from] = sharedValueSets.slice(i - 3, i) as number[];
    return [{ ...v, kind, site, from, waitMs: (-ROCKET_FRAMES - from) * MOTION.fireworkFrameMs }];
  });

interface Shared {
  get: () => unknown;
  set: (value: number) => void;
}
type Updater<T> = (() => T) & { __closure: unknown };
/** Each launcher's frame number, left then right: what its derived frame reads. */
const clocks = () =>
  (derivedUpdaters as Updater<number>[]).flatMap((update) =>
    Object.values(update.__closure as object).filter((v): v is Shared => isPass(v?.get?.())),
  );
type Props = { matrix?: number[]; opacity?: number; d?: string; fill?: string };
/** What launcher `i` draws now: where, and its three paths. */
const drawnBy = (i: number) => {
  const [place, ...paths] = (animatedPropsUpdaters as Updater<Props>[]).slice(i * 4, i * 4 + 4).map((update) => update());
  expect(place.opacity).toBe(1);
  return { matrix: place.matrix, paths: paths.map((p) => [p.d, p.fill]) };
};
const shown = (i: number) => drawnBy(i).paths.filter(([d]) => d !== '');

describe('the launchers', () => {
  it('wait 300 and 1500 ms, then run each frame for 70 ms, steadily', async () => {
    await render(sky());
    const [left, right] = launches();
    expect(launches()).toHaveLength(2);
    expect([left.waitMs, right.waitMs]).toEqual([300, 1500].map((ms) => expect.closeTo(ms)));
    for (const pass of [left, right]) {
      expect(pass.to).toBe(KINDS[pass.kind].frames);
      expect(pass.duration).toBeCloseTo((pass.to - pass.from) * MOTION.fireworkFrameMs);
      expect(pass.easing(0.3)).toBe(0.3);
      expect(pass.reduceMotion).toBe(ReduceMotion.Never);
    }
  });

  it('draw the rocket, then the burst, at their spot, and nothing in a gap', async () => {
    await render(sky());
    const passes = launches();
    const [left, right] = clocks();
    [left, right].forEach((at, i) => {
      const { kind, site, from } = passes[i];
      const [x, y] = SITES[i][site];
      at.set(from);
      expect(shown(i)).toEqual([]);
      at.set(-ROCKET_FRAMES - 0.01);
      expect(shown(i)).toEqual([]);
      for (const frame of [-ROCKET_FRAMES, -6, -1]) {
        at.set(frame + 0.9);
        expect(shown(i)).toEqual(rocket(frame + ROCKET_FRAMES));
        expect(drawnBy(i).matrix).toEqual([1, 0, 0, 1, x, rocketY(y, frame)]);
      }
      for (const frame of [0, 4, 15]) {
        at.set(frame + 0.5);
        expect(shown(i)).toEqual(burst(kind, frame));
        expect(drawnBy(i).matrix).toEqual([1, 0, 0, 1, x, y]);
      }
      at.set(KINDS[kind].frames);
      expect(shown(i)).toEqual([]);
    });
    // Never more than three paths a launcher, and no opacity or size in what moves them.
    expect(pathNodes()).toHaveLength(6);
  });

  it('set a new colour where each platform takes it', () => {
    expect(painted('M0 0h1z', '#FFF1B8', false)).toEqual({ d: 'M0 0h1z', fill: '#FFF1B8' });
    // react-native-svg's web shapes drop a `fill` string given after they mount.
    expect(painted('M0 0h1z', '#FFF1B8', true)).toEqual({ d: 'M0 0h1z', style: { fill: '#FFF1B8' } });
  });

  it('keep a gap still, so nothing is redrawn through it', async () => {
    await render(sky());
    const [at] = clocks();
    const frame = () => (derivedUpdaters as Updater<number>[])[0]();
    const seen = [-40, -30, -20, -13.5].map((n) => (at.set(n), frame()));
    expect(new Set(seen)).toEqual(new Set([-ROCKET_FRAMES - 1]));
  });

  it.each([
    [0, 600],
    [0.5, 1400],
    [0.999999, 2200],
  ])('wait between 0.6 and 2.2 s after a burst: a draw of %f is %i ms', async (draw, gap) => {
    jest.spyOn(Math, 'random').mockReturnValue(draw);
    await render(sky());
    await act(async () => launches()[0].callback(true));
    expect(launches()).toHaveLength(3);
    expect(launches()[2].waitMs).toBeCloseTo(gap, 2);
  });

  it('never repeat the kind or the spot just used', async () => {
    let seed = 1;
    jest.spyOn(Math, 'random').mockImplementation(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
    await render(sky());
    let last = launches()[0];
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      await act(async () => last.callback(true));
      const next = launches()[launches().length - 1];
      expect(next.kind).not.toBe(last.kind);
      expect(next.site).not.toBe(last.site);
      seen.add(`${next.kind},${next.site}`);
      last = next;
    }
    expect(seen.size).toBe(9);
  });

  it('give React nothing to render, however many they send up', async () => {
    const commits = jest.fn();
    await render(
      <Profiler id="sky" onRender={commits}>
        {sky()}
      </Profiler>,
    );
    commits.mockClear();
    for (let i = 0; i < 20; i++) await act(async () => launches()[launches().length - 1].callback(true));
    expect(launches()).toHaveLength(22);
    expect(commits).not.toHaveBeenCalled();
  });

  it('are cancelled on leaving the screen, and nothing starts them again', async () => {
    const hook = await render(sky());
    const running = launches();
    const ats = clocks();
    sharedValueSets.length = 0;
    await hook.unmount();
    for (const at of ats) expect(cancelled).toContain(at);
    expect(sharedValueSets).toEqual([-13, -13]);
    for (const pass of running) pass.callback(false);
    expect(sharedValueSets).toHaveLength(2);
  });

  it('stop for two still bursts when reduce motion comes on, and start afresh when it goes', async () => {
    await render(sky());
    const ats = clocks();
    await setReduced(true);
    for (const at of ats) expect(cancelled).toContain(at);
    sharedValueSets.length = 0;
    expect(pathNodes().length).toBeGreaterThan(0);
    await setReduced(false);
    expect(launches()).toHaveLength(2);
  });

  it('are one still willow and one still peony under reduce motion, as the mockup has them', async () => {
    mockReduced = true;
    await render(sky());
    expect(sharedValueSets).toEqual([]);
    expect(animatedPropsUpdaters).toEqual([]);
    const still = fireworksIn(source('TyoharCalm').split('data-part="fireworks">')[1].split('data-part=')[0]);
    expect(STILL_BURSTS.map((b) => b.kind)).toEqual([WILLOW, PEONY]);
    expect(still.map((s) => [s.x, s.y])).toEqual(STILL_BURSTS.map((b) => [b.x, b.y]));
    expect(pathNodes().map((n) => n.props.d)).toEqual(still.flatMap((s) => s.paths.map(([d]) => d)));
    expect(pathNodes()).toHaveLength(6);
  });
});

describe('the bomb going off (#225)', () => {
  interface Cut {
    to: number;
    duration: number;
    callback: (finished?: boolean) => void;
  }

  it('takes a climbing rocket out at the bang, and never lets it burst', async () => {
    const hook = await render(sky());
    const [left, right] = clocks();
    left.set(-12);
    right.set(-0.5);
    sharedValueSets.length = 0;
    await hook.rerender(sky(BANG));
    const [a, b] = sharedValueSets as Cut[];
    expect([a.duration, b.duration]).toEqual([MOTION.tyoharFailBangMs, MOTION.tyoharFailBangMs]);
    expect(a.to).toBeCloseTo(-12 + MOTION.tyoharFailBangMs / MOTION.fireworkFrameMs);
    expect(b.to).toBeLessThan(0);
    a.callback(true);
    expect(left.get()).toBe(-13);
  });

  it('cuts a burst short so its last sparks are gone by 640 ms, and sends nothing up after', async () => {
    const hook = await render(sky());
    const running = launches();
    const [left, right] = clocks();
    left.set(3);
    right.set(KINDS[running[1].kind].frames - 2);
    sharedValueSets.length = 0;
    await hook.rerender(sky(BANG));
    const [a, b] = sharedValueSets as Cut[];
    expect(a.duration).toBe(MOTION.tyoharFailSparksGoneMs);
    expect(a.to).toBeCloseTo(3 + MOTION.tyoharFailSparksGoneMs / MOTION.fireworkFrameMs);
    // One nearly over just ends.
    expect(b.duration).toBeCloseTo(2 * MOTION.fireworkFrameMs);
    for (const pass of running) pass.callback(false);
    a.callback(true);
    b.callback(true);
    // Both only went idle: no rocket was sent after.
    expect(sharedValueSets.slice(2)).toEqual([-13, -13]);
    expect([left.get(), right.get()]).toEqual([-13, -13]);
  });

  it('puts out a launcher that was only waiting at once', async () => {
    const hook = await render(sky());
    const [left] = clocks();
    left.set(-30);
    await hook.rerender(sky(BANG));
    expect(left.get()).toBe(-13);
  });

  it('shows no firework on a run that was already lost', async () => {
    await render(sky({ stage: 'out', animate: false }));
    expect(pathNodes()).toEqual([]);
    expect(sharedValueSets).toEqual([]);
  });

  it('under reduce motion fades the stills after the hold', async () => {
    mockReduced = true;
    const hook = await render(sky());
    await hook.rerender(sky(BANG));
    expect(sharedValueSets[sharedValueSets.length - 1]).toEqual(
      expect.objectContaining({ kind: 'delay', ms: MOTION.failHoldReducedMs, animation: expect.objectContaining({ to: 0, duration: MOTION.reducedFadeMs }) }),
    );
  });
});

describe('the game screen', () => {
  const view = (misses: string, undone = false) => {
    let run = beginWord(startRun('tyohar', 'medium'), { ...word('PATAKHA'), category: 'tyohar' }, false);
    for (const letter of misses) run = guess(run, letter).run;
    return (
      <GameView
        theme={THEMES.tyohar}
        run={undone ? { ...run } : run}
        mode="run"
        runMode="classic"
        onPress={jest.fn()}
        onPower={jest.fn()}
        powerEnabled={[false, false, false, false]}
        onBack={jest.fn()}
      />
    );
  };

  it('draws the show behind the scene, and runs it on through stage changes and an Undo', async () => {
    const hook = await render(view(''));
    const order = JSON.stringify(screen.toJSON());
    expect(order.indexOf('"scene-backdrop"')).toBeGreaterThan(-1);
    expect(order.indexOf('"scene-sky"')).toBeGreaterThan(order.indexOf('"scene-backdrop"'));
    expect(order.indexOf('"firework-0"')).toBeGreaterThan(order.indexOf('"scene-sky"'));
    expect(order.indexOf('"tyohar-hero-calm"')).toBeGreaterThan(order.indexOf('"firework-1"'));
    for (const misses of ['BC', 'BCDEF', 'BCDEFG', 'BC']) await hook.rerender(view(misses, true));
    expect(launches()).toHaveLength(2);
    expect(cancelled).not.toContain(clocks()[0]);
  });

  it('ends the show as the run is lost, and has none on a run that was already lost', async () => {
    const hook = await render(view('BCDEFG'));
    const [left] = clocks();
    left.set(-30);
    await hook.rerender(view('BCDEFGI'));
    // Still mounted, to cut what is in the sky short, but sent no further (#225).
    expect(JSON.stringify(screen.toJSON())).toContain('"firework-0"');
    expect(left.get()).toBe(-13);
    await hook.unmount();
    await render(view('BCDEFGI'));
    expect(JSON.stringify(screen.toJSON())).not.toContain('"firework-0"');
  });
});
