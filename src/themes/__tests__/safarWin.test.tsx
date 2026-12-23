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

import * as motion from '../motion';
import { MOTION, SAFAR_WIN_BEAT, SAFAR_WIN_LAST_LIFE_BEAT, SAFAR_WIN_TIMES } from '../motion';
import { framesOf } from '../scenes/hero/frames';
import type { Drawn } from '../scenes/hero/stages';
import { poseOf, warpAt, warpTracks } from '../scenes/hero/tracks';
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
/** The floor is broken in these, so a win mends the bridge before he runs (#245). */
const BROKEN: readonly Drawn[] = ['danger', 'lastLife'];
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
  jest.restoreAllMocks();
});

/** Puts the win back on the storyboard's own clock, on which its frames are drawn (#236). */
function onOldClock(from: Drawn) {
  const frames = design.winFrames(from) as { frame: string; from: number; to: number }[];
  const end = frames[frames.length - 1].to;
  jest.replaceProperty(motion, 'MOTION', { ...MOTION, safarWinBeatMs: end } as never);
  jest.replaceProperty(motion, 'SAFAR_WIN_TIMES', [[0, 0], [end, end]]);
  jest.replaceProperty(
    motion,
    BROKEN.includes(from) ? 'SAFAR_WIN_LAST_LIFE_BEAT' : 'SAFAR_WIN_BEAT',
    frames.map((f) => ({ frame: f.frame, share: (f.to - f.from) / end })) as never,
  );
}

describe("Safar's win", () => {
  it.each(STAGES)('plays for a word solved from %s, and nothing of it stays for the next one', async (from) => {
    const run = FROM[from];
    const hook = await render(view(run));
    expect(win()).toEqual([]);
    sharedValueSets.length = 0;
    await hook.rerender(view(solve(run)));
    // The stages make way: only one hero and one goat.
    expect(stages()).toEqual([]);
    expect(win()).toEqual(expect.arrayContaining(['hero-from', 'hero-run', 'hero-leap', 'hero-kneel', 'goat-cast', 'goatHead-cast']));
    expect(win().includes('planks-mend')).toBe(BROKEN.includes(from));
    expect(win().includes('kicks-cast')).toBe(!BROKEN.includes(from));
    // Only on the last life had the goat a rope to spit out.
    expect(win().includes('spit-cast')).toBe(from === 'lastLife');
    expect(timings()).toEqual([MOTION.safarWinBeatMs]);
    expect(screen.getByLabelText(crossing.homePicture)).toBeTruthy();

    const timers = jest.getTimerCount();
    await hook.rerender(view(beginWord(continueRun(solve(run)), word('CHAI'), false)));
    // The fireworks' timers are cleared with the win.
    expect(jest.getTimerCount()).toBeLessThan(timers);
    expect(win()).toEqual([]);
    expect(stages()).toHaveLength(1);
    expect(screen.queryByLabelText(crossing.homePicture)).toBeNull();
    await wait(MOTION.safarWinBeatMs);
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
    await wait(MOTION.safarWinBeatMs);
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
    // Off a broken floor the bridge ends as it began, so it is not faded into itself. Nor is the goat's body.
    expect(win().includes('newDeck-cast')).toBe(BROKEN.includes(from));
    expect(win()).not.toContain('goat-cast');
    // No firework flips: what is mounted stays mounted past the bursts.
    const mounted = shapes();
    await wait(MOTION.safarWinBeatMs);
    expect(shapes()).toBe(mounted);
  });
});

const withoutFireworks = (node: unknown): unknown => {
  if (Array.isArray(node)) return node.map(withoutFireworks);
  if (!node || typeof node !== 'object') return node;
  const { props, children } = node as { props: { testID?: string }; children: unknown[] | null };
  if (props.testID === 'safar-win-fireworks-cast') return null;
  return { ...node, children: children && withoutFireworks(children) };
};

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
  mockClock.at = ms / MOTION.safarWinBeatMs;
  await hook.rerender(scene(from, true));
  await wait(ms);
  await hook.rerender(scene(from, true, 1));
  return hook;
}

describe('the win as designed', () => {
  /** Where the file's old time `t` is played (#236). */
  const W = (t: number) => warpAt(SAFAR_WIN_TIMES, t);
  const isFirework = (name: string) => /^(fw|rocket)/.test(name);
  const split = (tracks: object) => Object.fromEntries(Object.entries(tracks).filter(([name]) => !isFirework(name)));

  it.each(STAGES)('keys a solve from %s as SafarUndoWin.tracks.js does, moved by the sheet', (from) => {
    expect(split(winTracks(from))).toEqual(warpTracks(split(design.winTracks(from)) as never, SAFAR_WIN_TIMES));
    expect(Object.keys(winTracks(from)).sort()).toEqual(Object.keys(design.winTracks(from)).sort());
  });

  // design/source/SlowerScenes.md: the fireworks have times of their own.
  it('bursts at 1000, 1400 and 1800, a picture every 130 ms, after a 400 ms climb', () => {
    const tracks = winTracks('danger');
    const on = (name: string) => {
      const times = Array.from({ length: MOTION.safarWinBeatMs + 1 }, (_, t) => t).filter((t) => poseOf(tracks[name], t).o === 1);
      return [times[0], times[times.length - 1] + 1];
    };
    [1000, 1400, 1800].forEach((at, i) => {
      const rocket = `rocket${i + 1}`;
      expect(on(rocket)).toEqual([at - 400, at]);
      expect([poseOf(tracks[rocket], at - 400).y, poseOf(tracks[rocket], at).y]).toEqual([70, 0]);
      for (let p = 0; tracks[`fw${i + 1}p${p + 1}`]; p++) {
        const stays = i > 0 && !tracks[`fw${i + 1}p${p + 2}`];
        expect([i, p, on(`fw${i + 1}p${p + 1}`)]).toEqual([i, p, [at + 130 * p, stays ? MOTION.safarWinBeatMs + 1 : at + 130 * (p + 1)]]);
      }
    });
  });

  it.each([
    ['calm', SAFAR_WIN_BEAT],
    ['uneasy', SAFAR_WIN_BEAT],
    ['danger', SAFAR_WIN_LAST_LIFE_BEAT],
    ['lastLife', SAFAR_WIN_LAST_LIFE_BEAT],
  ])('switches its pictures from %s when the tracks file does', (from, beat) => {
    const got = framesOf<string>(beat).map(({ frame, from: start }) => [frame, Math.round(start * MOTION.safarWinBeatMs)]);
    const want = design.winFrames(from) as { frame: string; from: number; to: number }[];
    expect(got).toEqual(want.map((f) => [f.frame, W(f.from)]));
    expect(W(want[want.length - 1].to)).toBe(MOTION.safarWinBeatMs);
  });

  // On the real clock (#236): what comes in as the stage picture goes, and calm's deck once the planks are home.
  it.each([
    ['calm', 'goatHead', 150],
    ['calm', 'friends', 150],
    ['danger', 'goatHead', 75],
    ['danger', 'newRail', 75],
    ['danger', 'newDeck', 475],
    ['lastLife', 'goatHead', 75],
    ['lastLife', 'newRail', 75],
    ['lastLife', 'newDeck', 475],
  ] as const)('from %s brings the %s in at %i ms', async (from, slot, ms) => {
    const shown = async (at_: number) => {
      const hook = await at(from, at_);
      const count = visible(screen.getByTestId(`safar-win-${slot}-cast`).toJSON()).length;
      await hook.unmount();
      jest.clearAllTimers();
      return count;
    };
    expect(await shown(ms - 1)).toBe(0);
    expect(await shown(ms)).toBeGreaterThan(0);
  });

  // He never runs across the gap (#245): from danger the floor is mended first, and it ends as calm's.
  describe('from danger', () => {
    const deckOf = (stage: string) => {
      const svg = new RegExp('<svg[^>]*viewBox="0 0 366 200"[^>]*>([\\s\\S]*?)</svg>').exec(source(`Safar${stage}.dc.html`))![1];
      return shapesOf((splitParts(svg).parts as Record<string, string>).deck).map((s) => s.what);
    };
    const calm = deckOf('Calm');
    // What only danger's floor has: its broken ends.
    const snapped = deckOf('Danger').filter((what) => !calm.includes(what));
    const onShow = () => visible(screen.toJSON()).map((s) => s.what);
    const expectCalm = () => {
      expect(onShow()).toEqual(expect.arrayContaining(calm));
      expect(onShow().filter((what) => snapped.includes(what))).toEqual([]);
    };

    it('has a calm deck under him from the first stride to the end', async () => {
      expect(snapped.length).toBeGreaterThan(3);
      const run = W(190);
      for (const ms of [run, run + 200, W(380), W(680), MOTION.safarWinBeatMs]) {
        const hook = await at('danger', ms);
        expectCalm();
        await hook.unmount();
        jest.clearAllTimers();
      }
    });

    // They would otherwise hang under the new planks and vanish in one frame as the deck is swapped.
    it('has faded the torn ends and loose planks before the old deck goes', async () => {
      const broken = /^(180\.3 164\.9 7 2|188\.3 175\.9|-6\.7 -2\.6 )/;
      const oldDeck = async (ms: number) => {
        const hook = await at('danger', ms);
        const shown = visible(screen.getByTestId('safar-win-oldDeck-cast').toJSON()).map((s) => s.what);
        await hook.unmount();
        jest.clearAllTimers();
        return shown;
      };
      expect((await oldDeck(W(30))).filter((what) => broken.test(what)).length).toBeGreaterThan(3);
      const swapping = await oldDeck(W(190) - 1);
      expect(swapping.length).toBeGreaterThan(3);
      expect(swapping.filter((what) => broken.test(what))).toEqual([]);
    });

    it('ends on calm\'s bridge when reopened', async () => {
      await render(view(solve(FROM.danger)));
      expectCalm();
    });

    it('fades to calm\'s bridge under reduce motion', async () => {
      mockReduced = true;
      mockClock.at = 0;
      // Nothing holds in the win, so the held clock needs no delay.
      jest.spyOn(jest.requireMock('react-native-reanimated'), 'withDelay').mockImplementation((...args: unknown[]) => args[1]);
      const hook = await render(scene('danger', false));
      // The fade is over.
      mockClock.at = 1;
      await hook.rerender(scene('danger', true));
      await hook.rerender(scene('danger', true, 1));
      expectCalm();
    });
  });

  // The storyboard frames: the layers, their order and where each one is. The goat's feet and the bridge included.
  it.each([
    ['uneasy', '', 220],
    ['uneasy', '', 380],
    ['uneasy', '', 530],
    ['uneasy', '', 740],
    ['uneasy', '', 860],
    ['uneasy', '', 1100],
    ['lastLife', 'last-life ', 0],
    ['lastLife', 'last-life ', 95],
    ['lastLife', 'last-life ', 285],
  ] as const)('from %s is the %sstoryboard frame at %i ms, shape for shape', async (from, name, ms) => {
    onOldClock(from);
    await at(from, ms);
    const frame = new RegExp(`<svg[^>]*aria-label="Safar ${name}win frame at ${ms} ms:[^"]*"[^>]*>([\\s\\S]*?)</svg>`).exec(
      source('SafarUndoWin.dc.html'),
    )![1];
    // All but the fireworks, which keep their own clock (#236).
    const want = shapesOf(frame.replace(/<use [^>]*><\/use>/g, '').replace(/<g data-part="fireworks">(?:<g[^>]*>(?:(?!<\/?g).)*<\/g>|(?!<\/?g).)*<\/g>/s, ''));
    // The valley and the low cloud are the stages' own, drawn under and over the win.
    const calm = /<svg[^>]*viewBox="0 0 366 200"[^>]*>([\s\S]*?)<\/svg>/.exec(source('SafarCalm.dc.html'))![1];
    const parts = splitParts(calm).parts as Record<string, string>;
    const got = visible(withoutFireworks(screen.toJSON())).slice(shapesOf(parts.valley).length, -shapesOf(parts.lowcloud).length);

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
    const tracks = winTracks(from);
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
    for (let ms = 20; ms <= MOTION.safarWinBeatMs; ms += 20) {
      await wait(20);
      most = Math.max(most, shapes());
      const due = Object.keys(drawnBy).filter((n) => poseOf(tracks[n], ms).o === 1);
      expect(fireworks()).toBe(due.reduce((sum, n) => sum + drawnBy[n], 0));
    }
    expect(most).toBeGreaterThan(200);
    expect(most).toBeLessThanOrEqual(320);
  });
});
