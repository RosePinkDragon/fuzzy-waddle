/** #204: Cricket's bowled beat, its keyframe tracks and the flop screen's picture. */
/// <reference types="node" />
import { act, render, screen } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';
import Svg from 'react-native-svg';

import { chase } from '@/copy/strings';
import { flopDelayMs } from '@/game/config';
import { chaseScore, type SceneFacts } from '@/game/chase';
import { lifeMarks } from '@/game/difficulty';
import { animatedPropsResults, sharedValueSets } from '../../../__mocks__/react-native-reanimated';

import { CRICKET_FAIL_BEAT, MOTION } from '../motion';
import { BOWLED_FRAMES, BOWLED_TRACKS, STRUCK_MS } from '../scenes/cricket/CricketFail';
import { poseAt } from '../scenes/hero/tracks';
import { THEMES } from '../themes';

let mockReduced = false;
jest.mock('@/lib/reducedMotion', () => ({
  reducedMotion: { get: () => mockReduced, subscribe: () => () => {} },
}));

/** SUPER OVER with E and R open, the last wicket just down. */
const out: SceneFacts = { openTiles: 4, totalTiles: 9, livesLost: 7, maxLives: 7, solved: false };
const lastLife = { ...out, livesLost: 6 };

const game = (stage: 'lastLife' | 'out', animate: boolean) => {
  const Scene = THEMES.cricket.scenes.Game;
  return (
    <Svg>
      <Scene marks={lifeMarks('medium', 0)} stage={stage} animate={animate} facts={stage === 'out' ? out : lastLife} />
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
  const n = node as Node;
  return [n, ...(n.children ?? []).flatMap(nodes)];
};
const drawn = () => nodes(screen.toJSON());
const writing = () => drawn().flatMap((n) => (typeof n.props.content === 'string' ? [n.props.content] : []));
/** The beat's groups that are mounted, as `slot-frame`, `slot-cast` or `slot-end`. */
const mounted = () => [...new Set([...JSON.stringify(screen.toJSON()).matchAll(/"cricket-bowled-(\w+-\w+)"/g)].map((m) => m[1]))].sort();
/** Every shape's geometry, in drawing order. */
const shapes = () =>
  drawn()
    .filter((n) => /^RNSVG(Path|Rect|Circle|Ellipse)$/.test(n.type))
    .map((n) => JSON.stringify([n.type, n.props.d, n.props.x, n.props.y, n.props.cx, n.props.cy]));

interface Recorded {
  kind: string;
  ms?: number;
  duration?: number;
  animation?: Recorded;
}
const animations = () => sharedValueSets.filter((v): v is Recorded => typeof v === 'object');
const moves = () => animatedPropsResults as { matrix: number[] }[];
const clear = () => {
  sharedValueSets.length = 0;
  animatedPropsResults.length = 0;
};
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));

beforeEach(() => {
  mockReduced = false;
  clear();
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

const CAST = ['stump1', 'stump2', 'stump3', 'bail1', 'bail2', 'bat', 'helmet', 'bowler'];
const AT_REST = [1, 0, 0, 1, 0, 0].map((n) => expect.closeTo(n));

describe('the bowled beat', () => {
  it('plays the five frames, in order, inside the flop hold', () => {
    expect(CRICKET_FAIL_BEAT.map((f) => f.frame)).toEqual(['miss', 'hit', 'land', 'dazed', 'out']);
    expect(CRICKET_FAIL_BEAT.reduce((sum, f) => sum + f.share, 0)).toBeCloseTo(1);
    expect(MOTION.failBeatMs).toBeLessThanOrEqual(flopDelayMs('cricket'));
    for (const track of Object.values(BOWLED_TRACKS)) {
      const times = track.keys.map(([at]) => at);
      expect(times).toEqual([...times].sort((a, b) => a - b));
      expect(times[times.length - 1]).toBeLessThanOrEqual(MOTION.failBeatMs);
    }
  });

  // design/source/SlowerScenes.md, "Cricket: bowled" (#239).
  it('cuts the frames and moves the keys as the sheet says', () => {
    const cuts = BOWLED_FRAMES.slice(1).map((f) => Math.round(f.from * MOTION.failBeatMs));
    expect(cuts).toEqual([230, 580, 810, 1043]);
    const times = (name: string) => BOWLED_TRACKS[name].keys.map(([at]) => at);
    expect(times('ball')).toEqual([0, 150]);
    // The flinch, the throw, and the bounce, which has times of its own.
    expect(times('hero')).toEqual([0, 150, 230, 392, 580, 580, 650, 730, 810]);
    expect(times('helmet').at(-1)).toBe(1090);
    expect(times('stars')).toEqual([810, 1043]);
    expect(times('bowler').slice(-3)).toEqual([580, 810, 1059]);
    expect(Math.round(STRUCK_MS)).toBe(230);
  });

  it('leaves everything that stays on exactly as the last frame draws it', () => {
    for (const name of CAST) {
      const { x, y, r, o } = poseAt(BOWLED_TRACKS[name].keys, MOTION.failBeatMs);
      expect([x, y, Math.abs(r % 360), o]).toEqual([0, 0, 0, 1]);
    }
  });

  it('has a track only for parts its art names', () => {
    const dir = path.resolve(__dirname, '../scenes/ported');
    const art = fs.readdirSync(dir).filter((f) => f.startsWith('CricketFail')).map((f) => fs.readFileSync(path.join(dir, f), 'utf8'));
    const names = new Set([...art.join('').matchAll(/<Move name="(\w+)">/g)].map((m) => m[1]));
    for (const name of Object.keys(BOWLED_TRACKS)) expect(names).toContain(name);
  });

  it('starts from the last life and moves everything at full size', async () => {
    const hook = await render(game('lastLife', false));
    clear();
    await hook.rerender(game('out', true));
    expect(animations()).toContainEqual(expect.objectContaining({ kind: 'timing', duration: MOTION.failBeatMs }));
    expect(mounted()).toEqual(expect.arrayContaining(['hero-miss', 'hero-out', 'stumps-cast', 'bat-cast', 'kit-cast', 'ball-miss']));
    // Nothing scales: every part is turned and shifted only. (The wicket number's pop can't be read in the mock.)
    const matrices = moves().flatMap((m) => (m.matrix && !m.matrix.some(Number.isNaN) ? [m.matrix] : []));
    expect(matrices.length).toBeGreaterThan(10);
    for (const [a, b, c, d] of matrices) expect(a * d - b * c).toBeCloseTo(1);
  });

  // A group with a paint of its own ignores its frame's, so on web every frame showed at once. The mock leaves
  // animated props off the nodes: this reads the paint set as written, the next two what the worklets return.
  it('gives a part that does not fade no paint of its own', async () => {
    const hook = await render(game('lastLife', false));
    await hook.rerender(game('out', true));
    const frames = drawn().filter((n) => /^cricket-bowled-(under|hero|ball)-\w+$/.test(String(n.props.testID)));
    expect(frames.length).toBeGreaterThan(8);
    for (const frame of frames) {
      for (const n of nodes(frame).slice(1)) expect(n.props.fillOpacity).toBeUndefined();
    }
  });

  it('shows only the first frame and the cast as the beat starts', async () => {
    const hook = await render(game('lastLife', false));
    clear();
    await hook.rerender(game('out', true));
    const painted = animatedPropsResults as { fillOpacity?: number }[];
    // The first frame's under, hero and ball, and the four cast slots.
    expect(painted.filter((p) => p.fillOpacity === 1)).toHaveLength(7);
  });

  it('hides the fallen helmet while reduce motion holds the first frame', async () => {
    mockReduced = true;
    const hook = await render(game('lastLife', false));
    await hook.rerender(game('out', true));
    const kit = drawn().find((n) => n.props.testID === 'cricket-bowled-kit-cast')!;
    expect(nodes(kit).slice(1).some((n) => n.props.fillOpacity === 0)).toBe(true);
  });

  // Android draws every mounted shape each frame, the hidden ones too.
  it('mounts no more than about 260 shapes', async () => {
    const hook = await render(game('lastLife', false));
    await hook.rerender(game('out', true));
    const count = drawn().filter((n) => /^RNSVG(Path|Rect|Circle|Ellipse|Line)$/.test(n.type)).length;
    expect(count).toBeGreaterThan(200);
    expect(count).toBeLessThanOrEqual(260);
  });

  it('keeps the chase on the board until the ball hits, then says all out', async () => {
    const hook = await render(game('lastLife', false));
    await hook.rerender(game('out', true));
    const score = chaseScore(out);
    expect(writing()).toEqual([chase.india, chase.score(score), chase.pakistan(score), chase.need(score)]);
    await wait(STRUCK_MS - 1);
    expect(writing()).not.toContain(chase.allOut);
    await wait(1);
    expect(writing()).toEqual([chase.india, chase.score(score), chase.allOut]);
    // The last wicket still pops, though the board comes up anew.
    expect(animations().filter((a) => a.kind === 'sequence')).toHaveLength(1);
  });

  it('holds the first frame under reduce motion, then fades to the last', async () => {
    mockReduced = true;
    const hook = await render(game('lastLife', false));
    clear();
    await hook.rerender(game('out', true));
    const fade = animations().find((a) => a.kind === 'delay')!;
    expect(fade.ms).toBe(MOTION.failHoldReducedMs);
    expect(fade.animation!.duration).toBe(MOTION.reducedFadeMs);
    expect(animations().filter((a) => a.kind === 'repeat')).toEqual([]);
    // Only the two ends: nothing of the frames in between.
    expect(mounted().filter((id) => /-(hit|land|dazed)$/.test(id))).toEqual([]);
    expect(mounted()).toEqual(expect.arrayContaining(['hero-miss', 'hero-out', 'stumps-cast', 'stumps-end']));
    await wait(MOTION.failHoldReducedMs - 1);
    expect(writing()).not.toContain(chase.allOut);
    await wait(1);
    expect(writing()).toContain(chase.allOut);
  });

  it('is the last frame, still, for a run that was already lost', async () => {
    await render(game('out', false));
    expect(mounted()).toEqual([]);
    expect(animations()).toEqual([]);
    expect(writing()).toEqual([chase.india, '24/7', chase.allOut]);
    for (const { matrix } of moves().filter((m) => m.matrix)) expect(matrix).toEqual(AT_REST);
  });

  it('draws the same picture on the flop screen, 20 units lower', async () => {
    await render(game('out', false));
    const still = shapes();
    await screen.unmount();
    const Lose = THEMES.cricket.scenes.Lose;
    await render(
      <Svg>
        <Lose facts={out} />
      </Svg>,
    );
    // The flop's own extra sky (two shapes), and the stadium, which the game draws behind the scene.
    const flop = shapes();
    expect(flop.slice(-40)).toEqual(still.slice(-40));
    expect(still.every((shape) => flop.includes(shape))).toBe(true);
    expect(writing()).toEqual([chase.india, '24/7', chase.allOut]);
    expect(drawn().some((n) => JSON.stringify(n.props.matrix) === '[1,0,0,1,0,20]')).toBe(true);
  });

  it('reuses art the flop mockup draws the same', () => {
    const read = (name: string) => fs.readFileSync(path.resolve(__dirname, `../../../design/source/${name}.dc.html`), 'utf8');
    const flop = read('CricketFlop');
    const outFrame = /aria-label="Cricket fail frame out: [^"]*">([\s\S]*?)<\/svg>/.exec(read('CricketFailBeat'))![1];
    const geometry = (svg: string) => new Set([...svg.matchAll(/ (?:d|transform|cx|x)="([^"]*)"/g)].map((m) => m[1]));
    const players = (svg: string) => geometry(svg.slice(svg.indexOf('data-part="bowler"')));
    const inFlop = players(flop);
    for (const value of players(outFrame)) expect(inFlop).toContain(value);
    expect(flop).toContain(`aria-label="${chase.bowledPicture} All out, India 36 for 7."`);
    expect(THEMES.cricket.scenes.loseLabelFor!(out)).toBe(`${chase.bowledPicture} ${chase.allOutA11y(chaseScore(out))}`);
  });
});

describe('poseAt', () => {
  const keys = [
    [100, { x: 10, o: 0 }],
    [200, { x: 20 }],
    [200, { x: 0 }, 'step'],
    [300, { x: 8 }, 'in'],
  ] as const;

  it('holds its ends, moves between keys and jumps where told', () => {
    expect(poseAt(keys, 0)).toEqual({ x: 10, y: 0, r: 0, o: 0 });
    expect(poseAt(keys, 150)).toEqual({ x: 15, y: 0, r: 0, o: 0.5 });
    expect(poseAt(keys, 199).x).toBeCloseTo(19.9);
    expect(poseAt(keys, 200).x).toBe(0);
    expect(poseAt(keys, 250).x).toBe(2);
    expect(poseAt(keys, 900).x).toBe(8);
  });
});
