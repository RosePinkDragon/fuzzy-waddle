/** #226: Tyohar's Undo relights a diya, on the movement of design/source/TyoharUndoWin. */
/// <reference types="node" />
import { act, render, screen } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';
import Svg from 'react-native-svg';

import { word } from '@/game/__tests__/helpers';
import { SOLVED_PAUSE_MS } from '@/game/config';
import { lifeMarks } from '@/game/difficulty';
import { applyPowerUp, UNDO } from '@/game/powerUps';
import { beginWord, continueRun, guess, startRun, type RunState } from '@/game/run';
import type { SceneMoment } from '@/hooks/useSceneMoment';
import { GameView } from '@/screens/GameView';
import { sharedValueSets } from '../../../__mocks__/react-native-reanimated';
import { splitParts } from '../../../scripts/lib/portScenes';

import { MOTION } from '../motion';
import { poseOf, type ChannelTrack, type Stop } from '../scenes/hero/tracks';
import { diyaX } from '../scenes/DiyaRow';
import { fuseSplit, UNLIT } from '../scenes/tyohar/Fuse';
import { TyoharGame } from '../scenes/tyohar/TyoharGame';
import { UNDO_TRACKS } from '../scenes/tyohar/TyoharUndo';
import { THEMES } from '../themes';
import { shapesOf, visible } from './storyboard';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
let mockReduced = false;
jest.mock('@/lib/reducedMotion', () => ({
  reducedMotion: { get: () => mockReduced, subscribe: () => () => {} },
}));

jest.mock('react-native-reanimated', () => jest.requireActual('./storyboard').heldReanimated());
const { Tick, held: mockClock } = jest.requireMock('react-native-reanimated');

const source = (name: string) => fs.readFileSync(path.resolve(__dirname, `../../../design/source/${name}.dc.html`), 'utf8');

const type = (run: RunState, letters: string) => [...letters].reduce((r, l) => guess(r, l).run, run);
const undo = (run: RunState) => applyPowerUp(run, UNDO, () => 0).run;
const begun = beginWord({ ...startRun('tyohar', 'medium'), powerUps: [3, 3, 3, 3] }, word('HAWA MAHAL'), false);
/** Of seven lives: 7 and 6 are calm, 5 and 4 uneasy, 3 and 2 danger, 1 the last life. */
const missed = (n: number) => type(begun, 'BCDEFG'.slice(0, n));
const [oneDown, twoDown, threeDown, fourDown, fiveDown, lastLife] = [1, 2, 3, 4, 5, 6].map(missed);

const view = (run: RunState, onPress = jest.fn()) => (
  <GameView
    theme={THEMES.tyohar}
    run={run}
    mode="run"
    runMode="classic"
    onPress={onPress}
    onPower={jest.fn()}
    powerEnabled={[false, false, false, false]}
    onBack={jest.fn()}
  />
);

const ids = (pattern: RegExp) => [...new Set([...JSON.stringify(screen.toJSON()).matchAll(pattern)].map((m) => m[1]))].sort();
/** The stage-player heroes mounted, the Undo's mounted slots, and whether a flare is. */
const stages = () => ids(/"tyohar-hero-(calm|uneasy|danger|lastLife)"/g);
const beat = () => ids(/"tyohar-undo-(\w+)-cast"/g);
const flare = () => ids(/"(tyohar-flare)-flare-cast"/g).length === 1;
const flames = () => ids(/"diya-flame-(\d)"/g).length;
interface Node {
  props: Record<string, unknown>;
  children: (Node | string)[] | null;
}
const nodes = (node: unknown): Node[] =>
  !node || typeof node !== 'object' ? [] : [node as Node, ...((node as Node).children ?? []).flatMap(nodes)];
const unburnt = () => nodes(screen.toJSON()).find((n) => n.props.testID === 'fuse-unburnt')!.props.d;
/** Where each flare bursts. */
const flareAt = () =>
  nodes(screen.toJSON())
    .filter((n) => n.props.testID === 'tyohar-flare-flare-cast')
    .flatMap(nodes)
    .flatMap((n) => (n.props.cx === undefined ? [] : [Number(n.props.cx)]));
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
const timings = () =>
  (sharedValueSets as { kind?: string; duration?: number }[]).flatMap((v) => (v?.kind === 'timing' && !('callback' in v) ? [v.duration] : []));

beforeEach(() => {
  mockReduced = false;
  mockClock.at = undefined;
  sharedValueSets.length = 0;
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

describe("Tyohar's Undo", () => {
  it.each([
    ['the last life to danger', lastLife, 'lastLife', 'danger', 1],
    ['danger to uneasy', fourDown, 'danger', 'uneasy', 3],
    ['uneasy to calm', twoDown, 'uneasy', 'calm', 5],
  ])('relights a diya and steps %s back in 360 ms', async (_, before, from, to, lit) => {
    const hook = await render(view(before));
    expect([stages(), beat(), flare(), flames()]).toEqual([[from], [], false, lit]);
    const wasBurnt = unburnt();
    sharedValueSets.length = 0;
    await hook.rerender(view(undo(before)));
    // The stages make way for the crossfade, and the diya is still out.
    expect(stages()).toEqual([]);
    expect(beat()).toEqual(expect.arrayContaining(['heroBefore', 'heroAfter', 'monkeyBefore', 'monkeyAfter', 'bomb', 'spark']));
    expect([flare(), flames(), unburnt()]).toEqual([true, lit, wasBurnt]);
    await wait(MOTION.undoDiyaMs - 1);
    expect(flames()).toBe(lit);
    await wait(1);
    expect(flames()).toBe(lit + 1);
    // It comes on at once: a fade of `stageChangeMs` would outlast the beat.
    expect(timings()).not.toContain(MOTION.stageChangeMs);
    await wait(MOTION.undoFuseMs - MOTION.undoDiyaMs - 1);
    expect(unburnt()).toBe(wasBurnt);
    await wait(1);
    expect(unburnt()).not.toBe(wasBurnt);
    await wait(MOTION.reliefMs - MOTION.undoFuseMs - 1);
    expect(beat()).not.toEqual([]);
    await wait(1);
    expect([stages(), beat(), flare(), flames()]).toEqual([[to], [], false, lit + 1]);
    expect(MOTION.reliefMs).toBe(360);
  });

  it.each([
    ['calm', oneDown, 6],
    ['uneasy', threeDown, 4],
    ['danger', fiveDown, 2],
  ])('within %s only relights the diya and runs the spark back', async (stage, before, lit) => {
    const hook = await render(view(before));
    sharedValueSets.length = 0;
    await hook.rerender(view(undo(before)));
    expect([stages(), beat(), flare(), flames()]).toEqual([[stage], [], true, lit]);
    // The spark's run, and no crossfade.
    expect(timings()).toEqual(stage === 'calm' ? [MOTION.reliefMs] : expect.arrayContaining([MOTION.undoSparkMs, MOTION.reliefMs]));
    expect(timings()).not.toContain(MOTION.stageChangeMs);
    await wait(MOTION.undoDiyaMs);
    expect(flames()).toBe(lit + 1);
    await wait(MOTION.reliefMs);
    expect([stages(), flare(), flames()]).toEqual([[stage], false, lit + 1]);
  });

  it.each([
    ['wrong', 'J', 'lastLife', 1],
    ['right', 'H', 'danger', 2],
  ])('takes a %s guess at once, and ends on its stage and diyas', async (_, letter, stage, lit) => {
    const press = jest.fn();
    const after = undo(lastLife);
    const hook = await render(view(lastLife, press));
    await hook.rerender(view(after, press));
    await act(async () => void screen.getByTestId(`key-${letter}`).props.onClick({}));
    expect(press).toHaveBeenCalledWith(letter);
    await hook.rerender(view(type(after, letter), press));
    expect([stages().includes(stage), beat(), flare()]).toEqual([true, [], false]);
    await wait(MOTION.lastLifeChangeMs);
    expect([stages(), flames()]).toEqual([[stage], lit]);
  });

  it('starts again for a second Undo, from where the first one ended', async () => {
    const hook = await render(view(lastLife));
    await hook.rerender(view(undo(lastLife)));
    // Nine marks here, the lit ones at the end: the eighth relights, then the seventh.
    expect(flareAt()).toEqual([diyaX(7, 9)]);
    await wait(MOTION.reliefMs - 1);
    await hook.rerender(view(undo(undo(lastLife))));
    expect(flareAt()).toEqual([diyaX(6, 9)]);
    // Danger to danger: the stage stays, and the diya the first one lit stays lit.
    expect([beat(), flare(), flames()]).toEqual([[], true, 2]);
    await wait(MOTION.undoDiyaMs);
    expect(flames()).toBe(3);
    await wait(MOTION.reliefMs);
    expect([stages(), flare()]).toEqual([['danger'], false]);
  });

  it('plays for no other way lives come back, nor on a resumed run', async () => {
    const still = () => expect([beat(), flare()]).toEqual([[], false]);
    const resumed = await render(view(undo(lastLife)));
    still();
    // A new word, with every life again.
    await resumed.rerender(view(beginWord({ ...undo(lastLife), livesLost: 0 }, word('CHAI'), false)));
    still();
    expect(flames()).toBe(7);
    await resumed.unmount();

    // A solved word wins one back; a boss round refills them all.
    const solved = type(lastLife, 'HAWML');
    const boss = beginWord(startRun('tyohar', 'medium'), word('HAWA MAHAL'), true);
    for (const [before, after] of [
      [solved, continueRun(solved)],
      [type(boss, 'BC'), type(boss, 'BCHAWML')],
    ]) {
      expect(after.livesLost).toBeLessThan(before.livesLost);
      const hook = await render(view(before));
      sharedValueSets.length = 0;
      await hook.rerender(view(after));
      still();
      // A solved word has its own beat (#227), but none of the Undo's.
      expect(timings().filter((ms) => ms === MOTION.reliefMs || ms === MOTION.undoSparkMs)).toEqual([]);
      await wait(SOLVED_PAUSE_MS);
      await hook.unmount();
    }
  });

  it('is a 150 ms fade with no flare under reduce motion', async () => {
    mockReduced = true;
    const hook = await render(view(lastLife));
    sharedValueSets.length = 0;
    await hook.rerender(view(undo(lastLife)));
    expect([beat(), flare()]).toEqual([[], false]);
    // The diya is on its way at once.
    expect(flames()).toBe(2);
    expect(stages()).toEqual(['danger', 'lastLife']);
    expect([...new Set(timings())]).toEqual([MOTION.reducedFadeMs]);
    await wait(MOTION.reducedFadeMs);
    expect(stages()).toEqual(['danger']);
    expect(MOTION.reducedFadeMs).toBe(150);
  });
});

/** The game art from the last life, as an Undo takes it to danger. `tick` draws posed parts again. */
const scene = (moment: SceneMoment, tick = 0) => (
  <Tick.Provider value={tick}>
    <Svg>
      <TyoharGame
        marks={lifeMarks('medium', moment.undone ? 5 : 6, 7)}
        stage={moment.undone ? 'danger' : 'lastLife'}
        animate={moment.undone}
        moment={moment}
      />
    </Svg>
  </Tick.Provider>
);
const UNTOUCHED: SceneMoment = { undos: 0, undone: false };
const UNDONE: SceneMoment = { undos: 1, undone: true };

const VALUES: { move: string; o: [number, number, string][]; x?: [number, number, string][] }[] = JSON.parse(
  /<!-- motion values\s*([\s\S]*?)-->/.exec(source('TyoharStageMotion'))![1],
).undo;
const EASES: Record<string, Stop[2]> = { s: 'step', l: undefined, i: 'in', o: 'out', e: 'inOut' };
const stops = (all?: [number, number, string][]) => all?.map(([at, v, e]): Stop => [at, v, EASES[e]]);
const value = (move: string) => VALUES.find((v) => v.move === move)!;

describe('the Undo as designed', () => {
  it.each(Object.entries(UNDO_TRACKS) as [string, ChannelTrack][])('moves %s as TyoharStageMotion does', (move, track) => {
    const want: ChannelTrack = {
      channels: { o: stops(value(move).o), ...(value(move).x && { x: stops(value(move).x) }) },
    };
    for (let t = 0; t <= MOTION.reliefMs; t += 5) expect(poseOf(track, t)).toEqual(poseOf(want, t));
  });

  it('switches the diya, fuse and spark when TyoharStageMotion does', () => {
    expect(value('diyasAfter').o[1]).toEqual([MOTION.undoDiyaMs, 1, 's']);
    expect(value('fuseAfter').o[1]).toEqual([MOTION.undoFuseMs, 1, 's']);
    expect(value('spark').x!.at(-1)![0]).toBe(MOTION.undoSparkMs);
  });

  // The storyboard frames, from the last life to danger: the layers, their order and where each one is.
  it.each([0, 100, 360])('at %i ms is the storyboard frame, shape for shape', async (ms) => {
    mockClock.at = 0;
    const hook = await render(scene(UNTOUCHED));
    mockClock.at = ms / MOTION.reliefMs;
    await hook.rerender(scene(UNDONE));
    await hook.rerender(scene(UNDONE, 1));

    const frame = new RegExp(`<svg[^>]*aria-label="Tyohar undo frame at ${ms} ms"[^>]*>([\\s\\S]*?)</svg>`).exec(
      source('TyoharUndoWin'),
    )![1];
    const parts = splitParts(frame).parts as Record<string, string>;
    const flareArt = /<g data-move="flare">[\s\S]*?<\/g>/.exec(parts.diyas)?.[0] ?? '';
    // The flare's circle is off at 0 ms and gone by 360.
    const want = shapesOf(`${flareArt}${parts.tint ?? ''}${parts.monkey}${parts.bomb}${parts.hero}`);
    const all = nodes(screen.toJSON());
    const got = ['tyohar-flare-flare', ...['tint', 'monkeyBefore', 'monkeyAfter', 'bomb', 'heroBefore', 'heroAfter', 'effects'].map((s) => `tyohar-undo-${s}`)]
      .flatMap((id) => visible(all.filter((n) => n.props.testID === `${id}-cast`)));

    expect(want.length).toBeGreaterThan(30);
    expect(got.map((s) => s.what)).toEqual(want.map((s) => s.what));
    // The mockups round a pose to a tenth or so.
    expect(got.filter((s, i) => s.at.some((v, j) => Math.abs(v - want[i].at[j]) > (j < 4 ? 0.002 : 0.3)))).toEqual([]);
  });

  // One moving part redraws the whole `Svg` on Android, and the beat mounts both pictures.
  it('mounts no more than 180 shapes', async () => {
    const hook = await render(scene(UNTOUCHED));
    await hook.rerender(scene(UNDONE));
    expect(JSON.stringify(screen.toJSON()).match(/"type":"RNSVG(Path|Rect|Circle|Ellipse|Line)"/g)!.length).toBeLessThanOrEqual(180);
  });

  it.each([
    ['keeps the spark in sight as it runs back to danger', 'lastLife', 6, 'danger', 5, true],
    ['lets the spark go on the way back to calm', 'uneasy', 2, 'calm', 1, false],
  ] as const)('%s', async (_, from, lostBefore, to, lostAfter, shown) => {
    const step = (moment: SceneMoment, tick = 0) => (
      <Tick.Provider value={tick}>
        <Svg>
          <TyoharGame
            marks={lifeMarks('medium', moment.undone ? lostAfter : lostBefore, 7)}
            stage={moment.undone ? to : from}
            animate={moment.undone}
            moment={moment}
          />
        </Svg>
      </Tick.Provider>
    );
    // The beat's clock is read as it mounts, so each moment is a run of its own.
    const sparkShows = async (ms: number) => {
      mockClock.at = 0;
      const hook = await render(step(UNTOUCHED));
      mockClock.at = ms / MOTION.reliefMs;
      await hook.rerender(step(UNDONE));
      await hook.rerender(step(UNDONE, 1));
      const seen = visible(nodes(screen.toJSON()).filter((n) => n.props.testID === 'tyohar-undo-spark-cast')).length > 0;
      await hook.unmount();
      return seen;
    };
    expect(await sparkShows(0)).toBe(true);
    expect(await sparkShows(MOTION.undoSparkMs)).toBe(true);
    expect(await sparkShows(MOTION.reliefMs)).toBe(shown);
  });

  it('flares the relit diya of a nine-mark row, where that row stands it', async () => {
    const nine = (moment: SceneMoment) => (
      <Svg>
        <TyoharGame marks={lifeMarks('easy', moment.undone ? 3 : 4)} stage="uneasy" animate={moment.undone} moment={moment} />
      </Svg>
    );
    const hook = await render(nine(UNTOUCHED));
    await hook.rerender(nine(UNDONE));
    expect(flareAt()).toEqual([diyaX(3, 9)]);
  });

  it('has the fuse burnt to the old place until it switches', async () => {
    const hook = await render(scene(UNTOUCHED));
    await hook.rerender(scene(UNDONE));
    expect(unburnt()).toBe(fuseSplit(UNLIT - 5).unburnt);
    await wait(MOTION.undoFuseMs);
    expect(unburnt()).toBe(fuseSplit(2).unburnt);
  });
});
