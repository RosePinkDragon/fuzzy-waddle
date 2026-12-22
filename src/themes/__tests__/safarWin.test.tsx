/** #217: a solved word gets him home, on the movement of design/source/SafarUndoWin. */
/// <reference types="node" />
import { act, render, screen } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';
import Svg from 'react-native-svg';

import { crossing } from '@/copy/strings';
import { word } from '@/game/__tests__/helpers';
import { lifeMarks } from '@/game/difficulty';
import { applyPowerUp, REVEAL, UNDO } from '@/game/powerUps';
import { beginWord, continueRun, guess, startRun, type RunState } from '@/game/run';
import { GameView } from '@/screens/GameView';
import { sharedValueSets } from '../../../__mocks__/react-native-reanimated';
import { splitParts } from '../../../scripts/lib/portScenes';

import { MOTION, SAFAR_WIN_BEAT, SAFAR_WIN_LAST_LIFE_BEAT } from '../motion';
import { framesOf } from '../scenes/hero/frames';
import type { Drawn } from '../scenes/hero/stages';
import { poseOf } from '../scenes/hero/tracks';
import { SafarGame } from '../scenes/safar/SafarGame';
import { winTracks } from '../scenes/safar/SafarWin';
import { THEMES } from '../themes';
import { shapesOf, visible } from './storyboard';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
let mockReduced = false;
jest.mock('@/lib/reducedMotion', () => ({
  reducedMotion: { get: () => mockReduced, subscribe: () => () => {} },
}));
jest.mock('react-native-reanimated', () => jest.requireActual('./storyboard').heldReanimated());
const { Tick, held: mockClock } = jest.requireMock('react-native-reanimated');

const source = (name: string) => fs.readFileSync(path.resolve(__dirname, `../../../design/source/${name}`), 'utf8');
const design = jest.requireActual('../../../design/source/SafarUndoWin.tracks.js');

const type = (run: RunState, letters: string) => [...letters].reduce((r, l) => guess(r, l).run, run);
const begun = beginWord({ ...startRun('safar', 'medium'), powerUps: [3, 3, 3, 3] }, word('HAWA MAHAL'), false);
/** Lives left: 6 calm, 5 uneasy, 3 danger, 1 last life. */
const FROM: Record<Drawn, RunState> = {
  calm: type(begun, 'B'),
  uneasy: type(begun, 'BC'),
  danger: type(begun, 'BCDE'),
  lastLife: type(begun, 'BCDEFG'),
};
const STAGES = Object.keys(FROM) as Drawn[];
const solve = (run: RunState) => type(run, 'HAWML');

const view = (run: RunState) => (
  <GameView
    theme={THEMES.safar}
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
/** The win's mounted slots and frames, as `slot-frame` (or `slot-cast`). */
const win = () => ids(/"safar-win-(\w+-\w+)"/g);
const stages = () => ids(/"safar-hero-(calm|uneasy|danger|lastLife)"/g);
const shapes = () => (tree().match(/"type":"RNSVG(Path|Rect|Circle|Ellipse|Line)"/g) ?? []).length;
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
/** The beat's length: a plain timing, or one held back (reduce motion). The train's passes have a callback. */
type Set = { kind?: string; duration?: number; animation?: Set };
const timings = () =>
  (sharedValueSets as Set[])
    .map((v) => (v?.kind === 'delay' ? v.animation! : v))
    .flatMap((v) => (v?.kind === 'timing' && !('callback' in v) ? [v.duration] : []));

beforeEach(() => {
  mockReduced = false;
  mockClock.at = undefined;
  sharedValueSets.length = 0;
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

describe("Safar's win", () => {
  it.each(STAGES)('plays for a word solved from %s, and nothing of it stays for the next one', async (from) => {
    const run = FROM[from];
    const hook = await render(view(run));
    expect(win()).toEqual([]);
    sharedValueSets.length = 0;
    await hook.rerender(view(solve(run)));
    // The stages make way: only one hero and one goat.
    expect(stages()).toEqual([]);
    expect(win()).toEqual(expect.arrayContaining(['hero-from', 'hero-run', 'hero-leap', 'hero-kneel', 'goat-cast']));
    expect(win().includes('planks-mend')).toBe(from === 'lastLife');
    expect(win().includes('kicks-cast')).toBe(from !== 'lastLife');
    expect(timings()).toEqual([MOTION.winBeatMs]);
    expect(screen.getByLabelText(crossing.homePicture)).toBeTruthy();

    const timers = jest.getTimerCount();
    await hook.rerender(view(beginWord(continueRun(solve(run)), word('CHAI'), false)));
    // The fireworks' timers are cleared with the win.
    expect(jest.getTimerCount()).toBeLessThan(timers);
    expect(win()).toEqual([]);
    expect(stages()).toHaveLength(1);
    expect(screen.queryByLabelText(crossing.homePicture)).toBeNull();
    await wait(MOTION.winBeatMs);
    expect(win()).toEqual([]);
  });

  it('plays for Window Seat solving a word with no wrong guess', async () => {
    const almost = type(begun, 'HAWM');
    const solved = applyPowerUp(almost, REVEAL, () => 0).run;
    expect(solved.status).toBe('solved');
    const hook = await render(view(almost));
    await hook.rerender(view(solved));
    expect(win()).toContain('hero-run');
  });

  it('takes over from an Undo repair that is still playing', async () => {
    const undone = applyPowerUp(FROM.lastLife, UNDO, () => 0).run;
    const hook = await render(view(FROM.lastLife));
    await hook.rerender(view(undone));
    await hook.rerender(view(solve(undone)));
    expect(tree()).not.toContain('safar-undo');
    expect(win()).toContain('hero-run');
  });

  it('keeps the last life on the sign as the bridge mends', async () => {
    const hook = await render(view(FROM.lastLife));
    await hook.rerender(view(solve(FROM.lastLife)));
    expect(screen.getByText('1 LEFT')).toBeTruthy();
  });

  it.each(STAGES)('shows its end, still, on a run reopened as solved from %s', async (from) => {
    await render(view(solve(FROM[from])));
    expect(timings()).toEqual([]);
    // The win's picture, not him back on the bridge.
    expect(stages()).toEqual([]);
    expect(win()).not.toContain('hero-run');
    expect(tree()).not.toContain('safar-win-hero');
    expect(screen.getByLabelText(crossing.homePicture)).toBeTruthy();
    await wait(MOTION.winBeatMs);
    expect(timings()).toEqual([]);
  });

  it.each(STAGES)('fades from %s straight to the last frame under reduce motion', async (from) => {
    mockReduced = true;
    const hook = await render(view(FROM[from]));
    sharedValueSets.length = 0;
    await hook.rerender(view(solve(FROM[from])));
    expect(timings()).toEqual([MOTION.reducedFadeMs]);
    expect(win().filter((id) => id.startsWith('hero-'))).toEqual(['hero-from', 'hero-kneel']);
    expect(win()).not.toContain('planks-mend');
    // Off the last life the bridge ends as it began, so it is not faded into itself.
    expect(win().includes('newDeck-cast')).toBe(from === 'lastLife');
    // No firework flips: what is mounted stays mounted past the bursts.
    const mounted = shapes();
    await wait(560);
    expect(shapes()).toBe(mounted);
  });
});

/** The game art as `from` is solved. `tick` draws posed parts again. */
const scene = (from: Drawn, solved: boolean, tick = 0) => (
  <Tick.Provider value={tick}>
    <Svg>
      <SafarGame
        marks={lifeMarks('medium', 0)}
        stage={from}
        animate={false}
        facts={{ openTiles: 0, totalTiles: 9, livesLost: 0, maxLives: 7, solved }}
        moment={{ undos: 0, undone: false, solvedFrom: solved ? { openTiles: 0, totalTiles: 9, livesLost: 0, maxLives: 7, solved: false } : undefined }}
      />
    </Svg>
  </Tick.Provider>
);

/** Solves from `from` with the clock held, then draws the picture at `ms`. */
async function at(from: Drawn, ms: number) {
  // The valley's clock is held at rest.
  mockClock.at = 0;
  const hook = await render(scene(from, false));
  mockClock.at = ms / MOTION.winBeatMs;
  await hook.rerender(scene(from, true));
  await wait(ms);
  await hook.rerender(scene(from, true, 1));
  return hook;
}

describe('the win as designed', () => {
  it.each(STAGES)('keys a solve from %s as SafarUndoWin.tracks.js does', (from) => {
    expect(winTracks(from)).toEqual(design.winTracks(from));
  });

  it.each([
    ['danger', SAFAR_WIN_BEAT],
    ['lastLife', SAFAR_WIN_LAST_LIFE_BEAT],
  ])('switches its pictures from %s when the tracks file does', (from, beat) => {
    const got = framesOf<string>(beat).map(({ frame, from: start }) => [frame, Math.round(start * MOTION.winBeatMs)]);
    const want = design.winFrames(from) as { frame: string; from: number; to: number }[];
    expect(got).toEqual(want.map((f) => [f.frame, f.from]));
    expect(want[want.length - 1].to).toBe(MOTION.winBeatMs);
  });

  // The storyboard frames: the layers, their order and where each one is. The goat's feet and the bridge included.
  it.each([
    ['danger', '', 220],
    ['danger', '', 380],
    ['danger', '', 530],
    ['danger', '', 740],
    ['danger', '', 860],
    ['danger', '', 1100],
    ['lastLife', 'last-life ', 0],
    ['lastLife', 'last-life ', 95],
    ['lastLife', 'last-life ', 285],
  ] as const)('from %s is the %sstoryboard frame at %i ms, shape for shape', async (from, name, ms) => {
    await at(from, ms);
    const frame = new RegExp(`<svg[^>]*aria-label="Safar ${name}win frame at ${ms} ms:[^"]*"[^>]*>([\\s\\S]*?)</svg>`).exec(
      source('SafarUndoWin.dc.html'),
    )![1];
    const want = shapesOf(frame.replace(/<use [^>]*><\/use>/g, ''));
    // The valley and the low cloud are the stages' own, drawn under and over the win.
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

  // One moving part redraws the whole `Svg` on Android, and the fireworks' pictures are most of the shapes.
  it.each(STAGES)('from %s mounts no more than 320 shapes, and of the fireworks only those on show', async (from) => {
    const art = splitParts(
      /<svg[^>]*aria-label="Safar beat art: party"[^>]*>([\s\S]*?)<\/svg>/.exec(source('SafarUndoWinArt.dc.html'))![1],
    ).parts as Record<string, string>;
    /** The shapes of each rocket and picture. */
    const drawnBy = Object.fromEntries(
      art.fireworks
        .split('data-move="')
        .slice(1)
        .map((chunk) => [chunk.slice(0, chunk.indexOf('"')), (chunk.match(/<(path|rect|circle|ellipse)\b/g) ?? []).length]),
    );
    const tracks = design.winTracks(from);
    const fireworks = () => {
      const count = (node: unknown): number => {
        if (Array.isArray(node)) return node.reduce((sum: number, n) => sum + count(n), 0);
        const { type: name, children } = (node ?? {}) as { type?: string; children?: unknown[] };
        return (/^RNSVG(Path|Rect|Circle|Ellipse)$/.test(name ?? '') ? 1 : 0) + (children ? count(children) : 0);
      };
      return count(screen.getByTestId('safar-win-fireworks-cast').toJSON());
    };

    mockClock.at = 0;
    const hook = await render(scene(from, false));
    mockClock.at = undefined;
    await hook.rerender(scene(from, true));
    let most = shapes();
    for (let ms = 20; ms <= MOTION.winBeatMs; ms += 20) {
      await wait(20);
      most = Math.max(most, shapes());
      const due = Object.keys(drawnBy).filter((n) => poseOf(tracks[n], ms).o === 1);
      expect(fireworks()).toBe(due.reduce((sum, n) => sum + drawnBy[n], 0));
    }
    expect(most).toBeGreaterThan(200);
    expect(most).toBeLessThanOrEqual(320);
  });
});
