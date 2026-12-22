/** #203: Cricket's living stages and the scoreboard drawn over them. */
/// <reference types="node" />
import { act, render, screen } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';
import Svg from 'react-native-svg';

import { chase } from '@/copy/strings';
import { ALL_WORDS } from '@/data/words';
import { tokenize } from '@/game/answer';
import { chaseScore, type SceneFacts } from '@/game/chase';
import type { DangerStage } from '@/game/danger';
import { lifeMarks } from '@/game/difficulty';
import { animatedPropsResults, sharedValueSets } from '../../../__mocks__/react-native-reanimated';

import { MOTION } from '../motion';
import { CRICKET_LOOPS, cricketGameLabel } from '../scenes/cricket/CricketGame';
import { GROUND_LOOPS } from '../scenes/cricket/CricketGround';
import { THEMES } from '../themes';

let mockReduced = false;
jest.mock('@/lib/reducedMotion', () => ({
  reducedMotion: { get: () => mockReduced, subscribe: () => () => {} },
}));

const STILL_STAGES = ['calm', 'uneasy', 'danger', 'lastLife'] as const;

/** SUPER OVER with E and R open, three lives down. */
const facts: SceneFacts = { openTiles: 4, totalTiles: 9, livesLost: 3, maxLives: 7, solved: false };

const scene = (stage: DangerStage, props: { animate?: boolean; facts?: SceneFacts } = { facts }) => {
  const Scene = THEMES.cricket.scenes.Game;
  return (
    <Svg>
      <Scene marks={lifeMarks('medium', 0)} stage={stage} animate={props.animate ?? false} facts={props.facts} />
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
/** Every string written in the scene, as react-native-svg holds it. */
const writing = () => drawn().flatMap((n) => (typeof n.props.content === 'string' ? [n.props.content] : []));
const mounted = (slot: string) =>
  [...JSON.stringify(screen.toJSON()).matchAll(new RegExp(`"cricket-${slot}-(\\w+)"`, 'g'))].map((m) => m[1]);

interface Recorded {
  kind: string;
  duration?: number;
  animation?: Recorded;
}
const animations = () => sharedValueSets.filter((v): v is Recorded => typeof v === 'object');
const clocks = () => animations().flatMap((a) => (a.kind === 'repeat' ? [a.animation!.duration] : []));
const pops = () => animations().filter((a) => a.kind === 'sequence');
const matrices = () => (animatedPropsResults as { matrix: number[] }[]).map((m) => m.matrix);
const clear = () => {
  sharedValueSets.length = 0;
  animatedPropsResults.length = 0;
};

beforeEach(() => {
  mockReduced = false;
  clear();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('the Cricket stages', () => {
  const mockupLabel = (stage: string) =>
    /viewBox="0 0 366 200"[^>]*aria-label="([^"]*) Scoreboard:/.exec(
      fs.readFileSync(path.resolve(__dirname, `../../../design/source/Cricket${stage[0].toUpperCase()}${stage.slice(1)}.dc.html`), 'utf8'),
    )![1];

  it.each(STILL_STAGES)('draws the %s still, with its own loop round and the ground clock', async (stage) => {
    await render(scene(stage));
    for (const slot of ['bowler', 'hero', 'stumps']) expect(mounted(slot)).toEqual([stage]);
    expect(clocks().sort()).toEqual([CRICKET_LOOPS[stage].periodMs, MOTION.skyLoopMs].sort());
    expect(cricketGameLabel(stage)).toBe(mockupLabel(stage));
  });

  it('keeps the approved, gentle round lengths', () => {
    expect(STILL_STAGES.map((s) => CRICKET_LOOPS[s].periodMs)).toEqual([9600, 3600, 2800, 2000]);
  });

  it('never loops a part faster than once a second', () => {
    const rounds = [
      ...STILL_STAGES.map((s) => [CRICKET_LOOPS[s].periodMs, CRICKET_LOOPS[s].parts] as const),
      [MOTION.skyLoopMs, GROUND_LOOPS] as const,
    ];
    for (const [periodMs, parts] of rounds) {
      for (const loop of Object.values(parts)) expect(periodMs / (loop.cycles ?? 1)).toBeGreaterThanOrEqual(1000);
    }
  });

  it('has a loop only for parts its art names', async () => {
    const ported = ['Calm', 'Uneasy', 'Danger', 'LastLife'].map((s) =>
      fs.readFileSync(path.resolve(__dirname, `../scenes/ported/Cricket${s}Scene.tsx`), 'utf8'),
    );
    const names = new Set([...ported.join('').matchAll(/<Move name="(\w+)">/g)].map((m) => m[1]));
    const looped = [GROUND_LOOPS, ...STILL_STAGES.map((s) => CRICKET_LOOPS[s].parts)].flatMap(Object.keys);
    for (const name of looped) expect(names).toContain(name);
  });

  // #203, the drawing-cost rules: one moving part redraws the whole `Svg` every frame.
  it.each(STILL_STAGES)('redraws about 100 shapes or fewer at %s, with the stadium apart', async (stage) => {
    await render(scene(stage));
    const shapes = drawn().filter((n) => /^RNSVG(Path|Rect|Circle|Ellipse|Line)$/.test(n.type));
    expect(shapes.length).toBeGreaterThan(80);
    expect(shapes.length).toBeLessThanOrEqual(110);
  });

  it('keeps the last life still up at out, with no fail beat yet', async () => {
    const hook = await render(scene('lastLife'));
    await hook.rerender(scene('out', { animate: true, facts: { ...facts, livesLost: 7 } }));
    expect(mounted('hero')).toEqual(['lastLife']);
    expect(writing()).toContain(chase.allOut);
  });

  it('plays a change between two stills and ends on the new one', async () => {
    jest.useFakeTimers();
    const hook = await render(scene('calm'));
    clear();
    await hook.rerender(scene('uneasy', { animate: true, facts }));
    expect(mounted('bowler')).toEqual(['calm', 'uneasy']);
    // The stumps are the same art at every stage, so they are never doubled.
    expect(mounted('stumps')).toEqual(['uneasy']);
    const fades = animations().flatMap((a) => (a.kind === 'timing' ? [a.duration] : []));
    expect(new Set(fades)).toEqual(new Set([MOTION.stageChangeMs]));
    await act(async () => void jest.advanceTimersByTime(MOTION.stageChangeMs));
    expect(mounted('bowler')).toEqual(['uneasy']);
  });

  it('brings the bowler in from where he stood, growing to his new size', async () => {
    const hook = await render(scene('uneasy'));
    clear();
    await hook.rerender(scene('danger', { animate: true, facts }));
    // Uneasy's bowler is 0.84 of full size at (309, 186), danger's 0.92 at (322, 187). Arriving, the new one
    // starts at the old one's place and size. (He has no loop at danger, so the mock's clock stays out of it.)
    const size = 0.84 / 0.92;
    const [a, , , d, e, f] = matrices().find((m) => Math.abs(m[0] - size) < 1e-9)!;
    expect(d).toBeCloseTo(size);
    expect([a * 322 + e, d * 187 + f]).toEqual([expect.closeTo(309), expect.closeTo(186)]);
  });

  it('is still under reduce motion, and changes by a plain fade', async () => {
    mockReduced = true;
    const hook = await render(scene('calm'));
    expect(clocks()).toEqual([]);
    for (const matrix of matrices()) expect(matrix).toEqual([1, 0, 0, 1, 0, 0]);
    clear();
    await hook.rerender(scene('uneasy', { animate: true, facts: { ...facts, livesLost: 4 } }));
    expect(clocks()).toEqual([]);
    // Nothing travels and the wicket doesn't pop.
    for (const matrix of matrices()) expect(matrix).toEqual([1, 0, 0, 1, 0, 0]);
    expect(pops()).toEqual([]);
    expect(new Set(animations().map((a) => a.duration))).toEqual(new Set([MOTION.reducedFadeMs]));
  });
});

describe('the Cricket scoreboard', () => {
  it.each([
    ['chasing', facts, [chase.india, '24/3', 'PAK 53', 'NEED 30']],
    ['won', { ...facts, openTiles: 9, solved: true }, [chase.india, '54/3', chase.won]],
    ['all out', { ...facts, livesLost: 7 }, [chase.india, '24/7', chase.allOut]],
  ])('is the only writing in the scene while %s', async (_, given, expected) => {
    await render(scene('uneasy', { facts: given }));
    expect(writing()).toEqual(expected);
    for (const n of drawn().filter((x) => x.type === 'RNSVGText')) {
      expect(JSON.stringify(n.props.font ?? n.props)).toContain('Mukta-ExtraBold');
      expect(JSON.stringify(n.props)).not.toContain('fontWeight');
    }
  });

  it('is not drawn without facts, so the challenge landing shows no letter count', async () => {
    await render(scene('calm', {}));
    expect(writing()).toEqual([]);
    expect(screen.queryByTestId('cricket-board')).toBeNull();
    expect(THEMES.cricket.scenes.labels.game).not.toMatch(/Scoreboard|India|Pakistan/);
  });

  it('adds the score to what a screen reader hears', () => {
    const picture = cricketGameLabel('uneasy');
    expect(cricketGameLabel('uneasy', facts)).toBe(`${picture} ${chase.boardA11y(chaseScore(facts))}`);
    const won = { ...facts, openTiles: 9, solved: true };
    expect(cricketGameLabel('uneasy', won)).toBe(`${picture} ${chase.wonA11y(chaseScore(won))}`);
    const out = { ...facts, livesLost: 7 };
    expect(cricketGameLabel('out', out)).toBe(`${cricketGameLabel('lastLife')} ${chase.allOutA11y(chaseScore(out))}`);
  });

  it('updates on a right guess without drawing the art again, and not at all for the same counts', async () => {
    const hook = await render(scene('uneasy'));
    clear();
    await hook.rerender(scene('uneasy', { facts: { ...facts } }));
    expect(animatedPropsResults).toEqual([]);
    await hook.rerender(scene('uneasy', { facts: { ...facts, openTiles: 5 } }));
    expect(writing()).toContain('30/3');
    expect(writing()).toContain('NEED 24');
    // Only the board's own moving group worked out its props again.
    expect(animatedPropsResults).toHaveLength(1);
  });

  it('pops the wicket number only when a wicket falls in play', async () => {
    const hook = await render(scene('uneasy'));
    const down = (livesLost: number, animate = true) => hook.rerender(scene('uneasy', { animate, facts: { ...facts, livesLost } }));
    clear();
    await down(4);
    expect(pops()).toHaveLength(1);
    await down(3); // Undo takes it back.
    await down(5, false); // A new word or a reopened run.
    expect(pops()).toHaveLength(1);
  });

  it('fits the longest answer in the bank, by the font’s own widths', () => {
    const letters = Math.max(...ALL_WORDS.map((w) => tokenize(w.answer).flat().filter((t) => !t.auto).length));
    const score = chaseScore({ openTiles: letters, totalTiles: letters, livesLost: 9, maxLives: 9, solved: false });
    const toWin = chaseScore({ openTiles: 0, totalTiles: letters, livesLost: 0, maxLives: 9, solved: false });
    const width = widths();
    // The board's two lines run from x 167 to 276.
    expect(width(chase.india, 15) + width(chase.score(score), 18)).toBeLessThan(109);
    expect(width(chase.pakistan(toWin), 13) + width(chase.need(toWin), 13)).toBeLessThan(109);
    // A result is centred on the board, 118 wide inside its edges.
    for (const result of [chase.won, chase.allOut]) expect(width(result, 13)).toBeLessThan(118);
  });
});

/** Text widths in Mukta ExtraBold, read from the font file's own advance widths. */
function widths() {
  const font = fs.readFileSync(
    path.resolve(__dirname, '../../../node_modules/@expo-google-fonts/mukta/800ExtraBold/Mukta_800ExtraBold.ttf'),
  );
  const tables = new Map<string, number>();
  for (let i = 0; i < font.readUInt16BE(4); i++) {
    const at = 12 + i * 16;
    tables.set(font.toString('latin1', at, at + 4), font.readUInt32BE(at + 8));
  }
  const unitsPerEm = font.readUInt16BE(tables.get('head')! + 18);
  const metrics = font.readUInt16BE(tables.get('hhea')! + 34);
  const cmap = tables.get('cmap')!;
  // The Windows Unicode subtable, in the segmented (format 4) layout.
  let table = 0;
  for (let i = 0; i < font.readUInt16BE(cmap + 2); i++) {
    const at = cmap + 4 + i * 8;
    if (font.readUInt16BE(at) === 3 && font.readUInt16BE(at + 2) === 1) table = cmap + font.readUInt32BE(at + 4);
  }
  const segments = font.readUInt16BE(table + 6) / 2;
  const glyph = (code: number) => {
    for (let s = 0; s < segments; s++) {
      const end = table + 14 + s * 2;
      const start = end + segments * 2 + 2;
      const delta = start + segments * 2;
      const range = delta + segments * 2;
      if (code > font.readUInt16BE(end) || code < font.readUInt16BE(start)) continue;
      const offset = font.readUInt16BE(range);
      const found = offset === 0 ? code : font.readUInt16BE(range + offset + (code - font.readUInt16BE(start)) * 2);
      return (found + font.readUInt16BE(delta)) & 0xffff;
    }
    throw new Error(`No glyph for ${String.fromCharCode(code)}`);
  };
  const hmtx = tables.get('hmtx')!;
  return (text: string, size: number) =>
    ([...text].reduce((sum, c) => sum + font.readUInt16BE(hmtx + Math.min(glyph(c.charCodeAt(0)), metrics - 1) * 4), 0) * size) /
    unitsPerEm;
}
