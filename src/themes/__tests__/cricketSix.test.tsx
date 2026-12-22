/** #205: Cricket's DRS review on Undo and the winning six, through the game screen and real run states. */
/// <reference types="node" />
import { act, render, screen } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';
import { AccessibilityInfo, Platform } from 'react-native';
import Svg from 'react-native-svg';

import { chase } from '@/copy/strings';
import { word } from '@/game/__tests__/helpers';
import { chaseScore, sceneFacts } from '@/game/chase';
import { SOLVED_PAUSE_MS } from '@/game/config';
import { lifeMarks } from '@/game/difficulty';
import { applyPowerUp, REVEAL, UNDO } from '@/game/powerUps';
import { beginWord, continueRun, guess, startRun, type RunState } from '@/game/run';
import { GameView } from '@/screens/GameView';
import { animatedPropsResults, animatedPropsUpdaters, ReduceMotion, sharedValueSets } from '../../../__mocks__/react-native-reanimated';

import { CRICKET_SIX_BEAT, MOTION } from '../motion';
import { FLIGHT_MS, REVIEW_TRACKS } from '../scenes/cricket/CricketReview';
import { HIT_MS, SIX_TRACKS } from '../scenes/cricket/CricketSix';
import type { Track } from '../scenes/hero/tracks';
import { THEMES } from '../themes';
import type { Theme } from '../types';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.setTimeout(30000);

let mockReduced = false;
jest.mock('@/lib/reducedMotion', () => ({
  reducedMotion: { get: () => mockReduced, subscribe: () => () => {} },
}));

const type = (run: RunState, letters: string) => [...letters].reduce((r, l) => guess(r, l).run, run);
const rng = () => 0;
const undo = (run: RunState) => applyPowerUp(run, UNDO, rng).run;
const begun = beginWord({ ...startRun('cricket', 'medium'), powerUps: [3, 3, 3, 3] }, word('SIXER'), false);
/** Lives left: 7 calm, 6 calm, 5 uneasy, 3 danger, 1 last life. */
const oneDown = type(begun, 'B');
const twoDown = type(begun, 'BC');
const lastLife = type(begun, 'BCFGHJ');

const view = (run: RunState, theme: Theme = THEMES.cricket, onPress = jest.fn()) => (
  <GameView
    theme={theme}
    run={run}
    mode="run"
    runMode="classic"
    onPress={onPress}
    onPower={jest.fn()}
    powerEnabled={[false, false, false, false]}
    onBack={jest.fn()}
  />
);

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
const drawn = () => nodes(screen.toJSON());
/** Every string written in the scene, as react-native-svg holds it. */
const board = () => drawn().flatMap((n) => (typeof n.props.content === 'string' ? [n.props.content] : []));
const ids = (pattern: RegExp) => [...new Set([...JSON.stringify(screen.toJSON()).matchAll(pattern)].map((m) => m[1]))].sort();
const reviewing = () => ids(/"cricket-review-(track-track)"/g).length === 1;
const six = () => ids(/"cricket-six-(\w+-\w+)"/g);
const stages = () => ids(/"cricket-hero-(\w+)"/g);

interface Recorded {
  kind: string;
  ms?: number;
  duration?: number;
  animation?: Recorded;
}
const animations = () => sharedValueSets.filter((v): v is Recorded => typeof v === 'object');
const matrices = () =>
  (animatedPropsResults as { matrix?: number[] }[]).flatMap((m) => (m.matrix && !m.matrix.some(Number.isNaN) ? [m.matrix] : []));
const clear = () => {
  sharedValueSets.length = 0;
  animatedPropsResults.length = 0;
  animatedPropsUpdaters.length = 0;
};
/** What the parts on `track` are painted with at `ms` of a beat of `total`, from their own worklets. */
const paintAt = (track: Track, ms: number, total: number) =>
  (animatedPropsUpdaters as (() => { fillOpacity?: number })[]).flatMap((update) => {
    const closure: unknown[] = Object.values((update as unknown as { __closure: object }).__closure);
    if (!closure.includes(track)) return [];
    const clock = closure.find((v) => !!v && typeof (v as { set?: unknown }).set === 'function') as { set: (t: number) => void };
    clock.set(ms / total);
    return [update().fillOpacity];
  });
const inside = (testID: string) => nodes(drawn().find((n) => n.props.testID === testID));
const hidden = (parts: Node[]) => parts.filter((n) => n.type === 'RNSVGGroup' && n.props.fillOpacity === 0);
const holdsBall = (n: Node) => nodes(n).some((c) => c.type === 'RNSVGCircle' && String(c.props.r) === '7');
const LANDED = '[1,0,0,1,0,14]';
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
const score = (run: RunState) => chaseScore(sceneFacts(run)!);

const os = Platform.OS;
let announce: jest.SpyInstance;
beforeEach(() => {
  mockReduced = false;
  clear();
  jest.useFakeTimers();
  announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  announce.mockClear();
});
afterEach(() => {
  Platform.OS = os;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('the DRS review', () => {
  it.each([
    ['calm to calm', oneDown, ['calm']],
    ['uneasy to calm', twoDown, ['uneasy']],
    ['last life to danger', lastLife, ['lastLife']],
  ])('plays the track on an Undo from %s, then takes it away', async (_, before, stage) => {
    const hook = await render(view(before));
    expect(reviewing()).toBe(false);
    expect(stages()).toEqual(stage);
    clear();
    await hook.rerender(view(undo(before)));
    expect(reviewing()).toBe(true);
    expect(animations()).toContainEqual(expect.objectContaining({ kind: 'timing', duration: MOTION.reliefMs }));
    // The stage's own ball goes at once and waits for the review's to pass, whatever Reanimated read at start-up.
    const wait200 = sharedValueSets.findIndex((v) => (v as Recorded).kind === 'delay');
    expect(sharedValueSets[wait200 - 1]).toBe(0);
    expect(sharedValueSets[wait200]).toMatchObject({ ms: FLIGHT_MS, reduceMotion: ReduceMotion.Never, animation: { to: 1 } });
    await wait(MOTION.reliefMs - 1);
    expect(reviewing()).toBe(true);
    await wait(1);
    expect(reviewing()).toBe(false);
    expect(MOTION.reliefMs).toBe(360);
  });

  it('fades the whole track and its ball before it is taken away', async () => {
    const hook = await render(view(twoDown));
    clear();
    await hook.rerender(view(undo(twoDown)));
    for (const track of Object.values(REVIEW_TRACKS)) {
      expect(paintAt(track, FLIGHT_MS, MOTION.reliefMs)).toEqual([1]);
      expect(paintAt(track, MOTION.reliefMs, MOTION.reliefMs)).toEqual([0]);
    }
  });

  it('gives a wicket and NOT OUT on the board, with keys live', async () => {
    const press = jest.fn();
    const after = undo(twoDown);
    const hook = await render(view(twoDown, THEMES.cricket, press));
    await hook.rerender(view(after, THEMES.cricket, press));
    expect(board()).toEqual([chase.india, '0/1', chase.notOut]);
    await act(async () => void screen.getByTestId('key-S').props.onClick({}));
    expect(press).toHaveBeenCalledWith('S');
  });

  it('keeps NOT OUT for the hold, then puts the chase back', async () => {
    const hook = await render(view(twoDown));
    const after = undo(twoDown);
    await hook.rerender(view(after));
    await wait(MOTION.undoHoldMs - 1);
    expect(board()).toContain(chase.notOut);
    await wait(1);
    expect(board()).toEqual([chase.india, '0/1', chase.pakistan(score(after)), chase.need(score(after))]);
  });

  it.each(['S', 'D'])('drops NOT OUT on the next guess that counts (%s)', async (letter) => {
    const hook = await render(view(twoDown));
    const after = undo(twoDown);
    await hook.rerender(view(after));
    await hook.rerender(view(type(after, letter)));
    expect(board()).not.toContain(chase.notOut);
    expect(board()).toContain(chase.need(score(type(after, letter))));
  });

  it('plays again for a second Undo', async () => {
    const hook = await render(view(twoDown));
    await hook.rerender(view(undo(twoDown)));
    await wait(MOTION.reliefMs - 1);
    clear();
    await hook.rerender(view(undo(undo(twoDown))));
    await wait(MOTION.reliefMs - 1);
    expect(reviewing()).toBe(true);
    await wait(1);
    expect(reviewing()).toBe(false);
  });

  it('is told to a screen reader once', async () => {
    Platform.OS = 'ios';
    const after = undo(twoDown);
    const hook = await render(view(twoDown));
    await hook.rerender(view(after));
    await hook.rerender(view({ ...after }));
    const line = chase.notOutA11y(score(after));
    expect(screen.getAllByText(line)).toHaveLength(1);
    expect(announce.mock.calls).toEqual([[line]]);
    await wait(MOTION.undoHoldMs);
    expect(screen.queryByText(line)).toBeNull();
    expect(announce).toHaveBeenCalledTimes(1);
  });

  it('only fades under reduce motion: no track', async () => {
    mockReduced = true;
    const hook = await render(view(twoDown));
    clear();
    await hook.rerender(view(undo(twoDown)));
    expect(reviewing()).toBe(false);
    expect(board()).toContain(chase.notOut);
    expect(animations().length).toBeGreaterThan(0);
    for (const a of animations()) expect(a).toMatchObject({ kind: 'timing', duration: MOTION.reducedFadeMs });
  });

  it('fades NOT OUT in under reduce motion, on an Undo that keeps the stage', async () => {
    mockReduced = true;
    const hook = await render(view(oneDown));
    clear();
    await hook.rerender(view(undo(oneDown)));
    expect(stages()).toEqual(['calm']);
    expect(animatedPropsResults).toContainEqual({ fillOpacity: 0 });
    expect(animations()).toEqual([expect.objectContaining({ kind: 'timing', to: 1, duration: MOTION.reducedFadeMs })]);
  });

  it('does not play for a resumed run, a new word, lives won back or a boss refill', async () => {
    const resumed = undo(twoDown);
    const hook = await render(view(resumed));
    expect(reviewing()).toBe(false);
    // Solved, then the next word with a life won back.
    const solved = type(twoDown, 'SIXER');
    const next = beginWord(continueRun(solved), word('BOWLER'), false);
    expect(next.livesLost).toBeLessThan(twoDown.livesLost);
    await hook.rerender(view(solved));
    await hook.rerender(view(next));
    expect(reviewing()).toBe(false);
    expect(board()).not.toContain(chase.notOut);
    // A boss win refills every life; its milestone screen comes before the next word.
    await hook.rerender(view(lastLife));
    await hook.rerender(view(beginWord(startRun('cricket', 'medium'), word('UMPIRE'), false)));
    expect(reviewing()).toBe(false);
    expect(board()).not.toContain(chase.notOut);
  });

  it('leaves nothing behind for a new word that comes at once', async () => {
    const hook = await render(view(twoDown));
    await hook.rerender(view(undo(twoDown)));
    await hook.rerender(view(beginWord(startRun('cricket', 'medium'), word('BOWLER'), false)));
    expect(reviewing()).toBe(false);
    expect(board()).not.toContain(chase.notOut);
  });

  it('does not play as Adventure moves from another category to Cricket', async () => {
    const filmy = beginWord(startRun('adventure', 'medium'), word('SHOLAY'), false);
    const hook = await render(view({ ...filmy, livesLost: 3 }, THEMES.filmy));
    await hook.rerender(view({ ...beginWord(filmy, word('SIXER'), false), livesLost: 1 }));
    expect(reviewing()).toBe(false);
    expect(board()).not.toContain(chase.notOut);
  });
});

describe('the winning six', () => {
  const win = (from: RunState) => type(from, 'SIXER');

  it('plays its three frames inside the solved pause', () => {
    expect(CRICKET_SIX_BEAT.map((f) => f.frame)).toEqual(['before', 'swing', 'jump']);
    expect(CRICKET_SIX_BEAT.reduce((sum, f) => sum + f.share, 0)).toBeCloseTo(1);
    expect(MOTION.winBeatMs).toBeLessThanOrEqual(SOLVED_PAUSE_MS);
    for (const track of Object.values(SIX_TRACKS)) {
      const times = track.keys.map(([at]) => at);
      expect(times).toEqual([...times].sort((a, b) => a - b));
      expect(times[times.length - 1]).toBeLessThanOrEqual(MOTION.winBeatMs);
    }
  });

  it('has a track only for parts its art names, as has the review', () => {
    const dir = path.resolve(__dirname, '../scenes/ported');
    const names = (prefix: string) => {
      const art = fs.readdirSync(dir).filter((f) => f.startsWith(prefix)).map((f) => fs.readFileSync(path.join(dir, f), 'utf8'));
      return new Set([...art.join('').matchAll(/<Move name="(\w+)">/g)].map((m) => m[1]));
    };
    for (const name of Object.keys(SIX_TRACKS)) expect(names('CricketSix')).toContain(name);
    for (const name of Object.keys(REVIEW_TRACKS)) expect(names('CricketReview')).toContain(name);
  });

  it.each([
    ['no wrong guess', begun],
    ['uneasy', twoDown],
    ['the last life', lastLife],
  ])('plays on a solve from %s, and the wickets stay', async (_, from) => {
    const hook = await render(view(from));
    clear();
    const solved = win(from);
    await hook.rerender(view(solved));
    expect(six()).toEqual(expect.arrayContaining(['hero-before', 'hero-swing', 'hero-jump', 'ball-before']));
    expect(stages()).toEqual([]);
    expect(animations()).toContainEqual(expect.objectContaining({ kind: 'timing', duration: MOTION.winBeatMs }));
    await wait(HIT_MS);
    expect(board()).toEqual([chase.india, `30/${from.livesLost}`, chase.won]);
  });

  it('plays when Free Hit opens the last letter', async () => {
    const from = type(lastLife, 'SIXE');
    const solved = applyPowerUp(from, REVEAL, rng).run;
    expect(solved.status).toBe('solved');
    const hook = await render(view(from));
    await hook.rerender(view(solved));
    expect(six()).toContain('hero-jump');
    await wait(HIT_MS);
    expect(board()).toContain(chase.won);
  });

  it('keeps the chase as it stood on the board until the bat meets the ball', async () => {
    const from = type(twoDown, 'SIXE');
    const hook = await render(view(from));
    await hook.rerender(view(win(twoDown)));
    await wait(HIT_MS - 1);
    expect(board()).toEqual([chase.india, chase.score(score(from)), chase.pakistan(score(from)), chase.need(score(from))]);
    await wait(1);
    expect(board()).toContain(chase.won);
    expect(HIT_MS).toBeCloseTo(130);
  });

  it('is told to a screen reader once, by name and score', async () => {
    Platform.OS = 'ios';
    const solved = win(twoDown);
    const hook = await render(view(twoDown));
    await hook.rerender(view(solved));
    await hook.rerender(view({ ...solved }));
    const line = chase.wonA11y(score(solved));
    expect(screen.getAllByText(line)).toHaveLength(1);
    expect(announce.mock.calls).toEqual([[line]]);
    expect(screen.getByLabelText(`${chase.sixPicture} ${line}`)).toBeTruthy();
  });

  it('moves everything at full size', async () => {
    const hook = await render(view(lastLife));
    clear();
    await hook.rerender(view(win(lastLife)));
    const all = matrices();
    expect(all.length).toBeGreaterThan(10);
    for (const [a, b, c, d] of all) expect(a * d - b * c).toBeCloseTo(1);
  });

  it('fades the ball out as he jumps', async () => {
    const hook = await render(view(lastLife));
    clear();
    await hook.rerender(view(win(lastLife)));
    const fading = paintAt(SIX_TRACKS.ball, 660, MOTION.winBeatMs);
    expect(Math.max(...(fading as number[]))).toBeCloseTo(0.6);
    const gone = paintAt(SIX_TRACKS.ball, 690, MOTION.winBeatMs);
    expect(gone).toHaveLength(3);
    expect(gone).toEqual([0, 0, 0]);
  });

  // Android draws every mounted shape each frame, the hidden ones too.
  it('mounts no more than about 330 shapes', async () => {
    const hook = await render(view(lastLife));
    await hook.rerender(view(win(lastLife)));
    const count = drawn().filter((n) => /^RNSVG(Path|Rect|Circle|Ellipse|Line)$/.test(n.type)).length;
    expect(count).toBeGreaterThan(200);
    expect(count).toBeLessThanOrEqual(330);
  });

  it('is its end, still, for a word that was already solved', async () => {
    Platform.OS = 'ios';
    await render(view(win(twoDown)));
    expect(six()).toEqual([]);
    expect(board()).toEqual([chase.india, '30/2', chase.won]);
    expect(announce).not.toHaveBeenCalled();
    // As the tracks leave it: the ball and its path are gone, and he has landed.
    expect(hidden(drawn()).some(holdsBall)).toBe(true);
    expect(hidden(drawn()).filter((n) => !holdsBall(n)).length).toBeGreaterThanOrEqual(11);
    expect(drawn().some((n) => JSON.stringify(n.props.matrix) === LANDED)).toBe(true);
  });

  it('fades from its first picture to its last under reduce motion, in 150ms', async () => {
    mockReduced = true;
    const hook = await render(view(lastLife));
    clear();
    await hook.rerender(view(win(lastLife)));
    const fade = animations().find((a) => a.kind === 'delay')!;
    expect(fade.ms).toBe(0);
    expect(fade.animation!.duration).toBe(MOTION.reducedFadeMs);
    expect(animations().filter((a) => a.kind === 'repeat')).toEqual([]);
    expect(six().filter((id) => id.endsWith('-swing'))).toEqual([]);
    expect(six()).toEqual(expect.arrayContaining(['hero-before', 'hero-jump']));
    expect(board()).toContain(chase.won);
    // The last picture is as the tracks leave it, not the raw art.
    expect(hidden(inside('cricket-six-ball-jump')).some(holdsBall)).toBe(true);
    expect(hidden(inside('cricket-six-trail-jump'))).toHaveLength(11);
    expect(inside('cricket-six-hero-jump').some((n) => JSON.stringify(n.props.matrix) === LANDED)).toBe(true);
  });

  it('leaves nothing of the win for the next word', async () => {
    const solved = win(twoDown);
    const hook = await render(view(twoDown));
    await hook.rerender(view(solved));
    await hook.rerender(view(beginWord(continueRun(solved), word('BOWLER'), false)));
    expect(six()).toEqual([]);
    expect(stages()).toEqual(['calm']);
    expect(board()).not.toContain(chase.won);
  });

  it('draws no beat without a moment, as on the challenge landing', async () => {
    const Scene = THEMES.cricket.scenes.Game;
    await render(
      <Svg>
        <Scene marks={lifeMarks('medium', 0)} stage="calm" animate={false} />
      </Svg>,
    );
    expect(six()).toEqual([]);
    expect(reviewing()).toBe(false);
  });
});
