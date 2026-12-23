/** #216: Safar's Undo mends the bridge, on the movement of design/source/SafarUndoWin. */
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

import { MOTION, SAFAR_UNDO_BEAT } from '../motion';
import { framesOf } from '../scenes/hero/frames';
import type { Drawn } from '../scenes/hero/stages';
import { SafarGame } from '../scenes/safar/SafarGame';
import { undoTracks } from '../scenes/safar/SafarUndo';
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
const undo = (run: RunState) => applyPowerUp(run, UNDO, () => 0).run;
const begun = beginWord({ ...startRun('safar', 'medium'), powerUps: [3, 3, 3, 3] }, word('HAWA MAHAL'), false);
/** Lives left: 6 calm, 5 uneasy, 3 danger, 1 last life. */
const oneDown = type(begun, 'B');
const twoDown = type(begun, 'BC');
const fourDown = type(begun, 'BCDE');
const lastLife = type(begun, 'BCDEFG');

const view = (run: RunState, onPress = jest.fn()) => (
  <GameView
    theme={THEMES.safar}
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
/** The repair's mounted slots and frames, as `slot-frame` (or `slot-cast`). */
const repair = () => ids(/"safar-undo-(\w+-\w+)"/g);
const stages = () => ids(/"safar-hero-(calm|uneasy|danger|lastLife)"/g);
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
/** The plain timings: the train's passes, which have an end callback, are not fades. */
const fades = () =>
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

describe("Safar's Undo repair", () => {
  it.each([
    ['the last life to danger', lastLife, 'lastLife', 'danger'],
    ['danger to uneasy', fourDown, 'danger', 'uneasy'],
    ['uneasy to calm', twoDown, 'uneasy', 'calm'],
    ['calm to calm, the stage it was at', oneDown, 'calm', 'calm'],
  ])('plays for 360 ms from %s, then leaves the new stage', async (_, before, from, to) => {
    const hook = await render(view(before));
    expect(stages()).toEqual([from]);
    expect(repair()).toEqual([]);
    await hook.rerender(view(undo(before)));
    // The stages make way: only one bridge is mounted.
    expect(stages()).toEqual([]);
    expect(repair()).toEqual(expect.arrayContaining(['hero-from', 'hero-mend', 'hero-to', 'planks-mend', 'glow-cast', 'goat-cast', 'goatHead-mend']));
    // Only from the last life has the goat a rope to spit out.
    expect(repair().includes('spit-cast')).toBe(from === 'lastLife');
    await wait(MOTION.reliefMs - 1);
    expect(repair()).not.toEqual([]);
    await wait(1);
    expect(repair()).toEqual([]);
    expect(stages()).toEqual([to]);
    expect(MOTION.reliefMs).toBe(360);
  });

  it.each([
    ['wrong', 'J', 'lastLife'],
    ['right', 'H', 'danger'],
  ])('takes a %s guess at once, and ends on its stage', async (_, letter, stage) => {
    const press = jest.fn();
    const after = undo(lastLife);
    const hook = await render(view(lastLife, press));
    await hook.rerender(view(after, press));
    await act(async () => void screen.getByTestId(`key-${letter}`).props.onClick({}));
    expect(press).toHaveBeenCalledWith(letter);
    await hook.rerender(view(type(after, letter), press));
    expect(repair()).toEqual([]);
    expect(stages()).toEqual([stage]);
  });

  it('starts again for a second Undo, from where the first one ended', async () => {
    const hook = await render(view(lastLife));
    await hook.rerender(view(undo(lastLife)));
    await wait(MOTION.reliefMs - 1);
    await hook.rerender(view(undo(undo(lastLife))));
    await wait(MOTION.reliefMs - 1);
    // Danger to danger: the old stage has its deck.
    expect(repair()).toContain('deck-from');
    expect(repair()).not.toContain('wreckL-cast');
    await wait(1);
    expect(repair()).toEqual([]);
  });

  it('plays for no other way lives come back, nor on a resumed run', async () => {
    const resumed = await render(view(undo(lastLife)));
    expect(repair()).toEqual([]);
    // A new word, with every life again.
    await resumed.rerender(view(beginWord({ ...undo(lastLife), livesLost: 0 }, word('CHAI'), false)));
    expect(repair()).toEqual([]);
    await resumed.unmount();

    // A solved word wins one back; a boss round refills them all.
    const solved = type(lastLife, 'HAWML');
    const boss = beginWord(startRun('safar', 'medium'), word('HAWA MAHAL'), true);
    for (const [before, after] of [
      [solved, continueRun(solved)],
      [type(boss, 'BC'), type(boss, 'BCHAWML')],
    ]) {
      expect(after.livesLost).toBeLessThan(before.livesLost);
      const hook = await render(view(before));
      await hook.rerender(view(after));
      expect(repair()).toEqual([]);
      await wait(SOLVED_PAUSE_MS);
      await hook.unmount();
    }
  });

  // The stage player fades only what differs, so nothing that stays turns see-through.
  it.each([
    ['the last life to danger', lastLife, ['danger', 'lastLife'], 'danger', [MOTION.reducedFadeMs]],
    ['calm to calm', oneDown, ['calm'], 'calm', []],
  ])("is the stages' own change under reduce motion, from %s", async (_, before, during, to, ms) => {
    mockReduced = true;
    const hook = await render(view(before));
    sharedValueSets.length = 0;
    await hook.rerender(view(undo(before)));
    expect(repair()).toEqual([]);
    expect(stages()).toEqual(during);
    // One goat, never faded into itself.
    expect(ids(/"safar-goat-(\w+)"/g)).toHaveLength(1);
    expect([...new Set(fades())]).toEqual(ms);
    await wait(MOTION.reducedFadeMs);
    expect(stages()).toEqual([to]);
    expect(MOTION.reducedFadeMs).toBe(150);
  });
});

/** A torn end of danger's floor, or one of its loose planks, by its geometry. */
const isBroken = (what: string) => /^(180\.3 164\.9 7 2|188\.3 175\.9|-6\.7 -2\.6 )/.test(what);

/** The game art from the last life, as an Undo takes it to danger. `tick` draws posed parts again. */
const scene = (moment: SceneMoment, tick = 0) => (
  <Tick.Provider value={tick}>
    <Svg>
      <SafarGame marks={lifeMarks('medium', 0)} stage={moment.undone ? 'danger' : 'lastLife'} animate={moment.undone} moment={moment} />
    </Svg>
  </Tick.Provider>
);
const UNTOUCHED: SceneMoment = { undos: 0, undone: false };
const UNDONE: SceneMoment = { undos: 1, undone: true };

describe('the repair as designed', () => {
  const STAGES = ['calm', 'uneasy', 'danger', 'lastLife'] as const;
  // An Undo ends on the same stage or a safer one, never on the last life.
  const changes = STAGES.flatMap((from, i) =>
    STAGES.filter((to, j) => j <= i && to !== 'lastLife').map((to): [Drawn, Drawn] => [from, to]),
  );

  it.each(changes)('keys %s to %s as SafarUndoWin.tracks.js does', (from, to) => {
    expect(undoTracks(from, to)).toEqual(design.undoTracks(from, to));
  });

  it('switches its pictures when the tracks file does', () => {
    const at = framesOf<string>(SAFAR_UNDO_BEAT).map(({ frame, from }) => [frame, Math.round(from * MOTION.reliefMs)]);
    expect(at).toEqual(design.UNDO_FRAMES.map(({ frame, from }: { frame: string; from: number }) => [frame, from]));
    expect(design.UNDO_FRAMES[2].to).toBe(MOTION.reliefMs);
  });

  // One moving part redraws the whole `Svg` on Android, and the beat mounts all its frames.
  it('mounts no more than 320 shapes', async () => {
    const hook = await render(scene(UNTOUCHED));
    await hook.rerender(scene(UNDONE));
    expect(JSON.stringify(screen.toJSON()).match(/"type":"RNSVG(Path|Rect|Circle|Ellipse|Line)"/g)!.length).toBeLessThanOrEqual(320);
  });

  it.each(changes)('jerks and spits only from the last life, %s to %s', (from, to) => {
    const tracks = undoTracks(from, to);
    expect('spit' in tracks).toBe(from === 'lastLife');
    expect('jaw' in tracks).toBe(from === 'lastLife');
    // From danger the head also goes back down to the grass.
    expect('gHead' in tracks).toBe(from === 'lastLife' || (from === 'danger' && to !== 'danger'));
  });

  // The old stage's loose planks drop away; the new stage's own must still be there.
  it("shows uneasy's loose plank in its picture after danger's have dropped", async () => {
    const deck = (stage: string) => {
      const svg = /<svg[^>]*viewBox="0 0 366 200"[^>]*>([\s\S]*?)<\/svg>/.exec(source(`Safar${stage}.dc.html`))![1];
      return shapesOf((splitParts(svg).parts as Record<string, string>).deck).map((s) => s.what);
    };
    const game = (stage: 'danger' | 'uneasy', tick = 0) => (
      <Tick.Provider value={tick}>
        <Svg>
          <SafarGame
            marks={lifeMarks('medium', 0)}
            stage={stage}
            animate={stage === 'uneasy'}
            moment={stage === 'uneasy' ? UNDONE : UNTOUCHED}
          />
        </Svg>
      </Tick.Provider>
    );
    mockClock.at = 0;
    const hook = await render(game('danger'));
    mockClock.at = 300 / MOTION.reliefMs;
    await hook.rerender(game('uneasy'));
    await hook.rerender(game('uneasy', 1));
    const to = visible(screen.getByTestId('safar-undo-deck-to').toJSON());
    expect(to.map((s) => s.what)).toEqual(deck('Uneasy'));
  });

  /** The game art as an Undo takes it from danger to `to`, `ms` into the repair. */
  async function mending(to: 'danger' | 'uneasy' | 'calm', ms: number) {
    const game = (stage: Drawn, moment: SceneMoment, tick = 0) => (
      <Tick.Provider value={tick}>
        <Svg>
          <SafarGame marks={lifeMarks('medium', 0)} stage={stage} animate={moment.undone} moment={moment} />
        </Svg>
      </Tick.Provider>
    );
    mockClock.at = 0;
    const hook = await render(game('danger', UNTOUCHED));
    mockClock.at = ms / MOTION.reliefMs;
    await hook.rerender(game(to, UNDONE));
    await hook.rerender(game(to, UNDONE, 1));
    return visible(screen.getByTestId('safar-undo-deck-mend').toJSON()).map((s) => s.what);
  }
  const ropeSvg = /<svg[^>]*aria-label="Safar beat art: repair"[^>]*>([\s\S]*?)<\/svg>/.exec(source('SafarUndoWinArt.dc.html'))![1];
  const rope = shapesOf((splitParts(ropeSvg).parts as Record<string, string>).rope).map((s) => s.what);

  it.each(['uneasy', 'calm'] as const)('draws the whole rope under the old deck from danger to %s', async (to) => {
    const got = await mending(to, 100);
    expect(rope.length).toBeGreaterThan(0);
    expect(got.slice(0, rope.length)).toEqual(rope);
    expect(got.length).toBeGreaterThan(rope.length);
  });

  // They would otherwise hang under the new planks and vanish in one frame as the deck is swapped.
  it.each(['uneasy', 'calm'] as const)('has faded the torn ends and loose planks before the deck is swapped, to %s', async (to) => {
    const before = await mending(to, 60);
    const swapping = await mending(to, 249);
    expect(before.filter(isBroken).length).toBeGreaterThan(3);
    expect(swapping.filter(isBroken)).toEqual([]);
    expect(swapping.length).toBeGreaterThan(rope.length);
  });

  // The storyboard frames, from the last life to danger: the layers, their order and where each one is.
  it.each([20, 90, 150, 360])('at %i ms is the storyboard frame, shape for shape', async (ms) => {
    // The valley's clock is held at rest.
    mockClock.at = 0;
    const hook = await render(scene(UNTOUCHED));
    mockClock.at = ms / MOTION.reliefMs;
    await hook.rerender(scene(UNDONE));
    await hook.rerender(scene(UNDONE, 1));

    const frame = new RegExp(`<svg[^>]*aria-label="Safar Undo frame at ${ms} ms:[^"]*"[^>]*>([\\s\\S]*?)</svg>`).exec(
      source('SafarUndoWin.dc.html'),
    )![1];
    const want = shapesOf(frame.replace(/<use [^>]*><\/use>/g, ''));
    // The valley and the low cloud are the stages' own, drawn under and over the repair.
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
});
