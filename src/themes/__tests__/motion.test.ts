/// <reference types="node" />
/**
 * #112: the shared animation timings, and the guard that keeps later #109 work on them.
 *
 * - `MOTION` is the one place a duration lives, so it is checked as data.
 * - The guard reads source files: no component, screen, route or scene may carry a numeric-literal duration,
 *   and nothing may use Reanimated's `useReducedMotion` or `ReducedMotionConfig`. Reanimated reads the
 *   system setting once at start-up, so it can't follow a change (see `useReduceMotion`).
 */
import * as fs from 'fs';
import * as path from 'path';

import { flopDelayMs, SOLVED_PAUSE_MS, solvedPauseMs } from '@/game/config';
import { ALL_WORDS } from '@/data/words';

import { FAIL_BEAT, LAST_LIFE_PULSE, MOTION, SAFAR_FALL_TIMES, SAFAR_WIN_TIMES, TYOHAR_BLAST_TIMES, TYOHAR_WIN_TIMES } from '../motion';
import { warpAt, warpTracks } from '../scenes/hero/tracks';

describe('MOTION', () => {
  it('keeps today\'s timings', () => {
    expect(MOTION.tilePopMs).toBe(160);
    expect(MOTION.stampDropMs).toBe(260);
  });

  it('is frozen, so a component cannot change a duration', () => {
    expect(Object.isFrozen(MOTION)).toBe(true);
  });

  it('holds only positive, finite durations in milliseconds', () => {
    for (const [key, ms] of Object.entries(MOTION)) {
      expect(Number.isFinite(ms)).toBe(true);
      expect(ms).toBeGreaterThan(0);
      expect(key).toMatch(/Ms$/);
    }
  });

  const keys = Object.keys(MOTION) as (keyof typeof MOTION)[];
  const loops = keys.filter((k) => k.endsWith('LoopMs'));

  // Not beats that every hold must fit: the win plays in the solved pause, the Undo hold blocks nothing
  // (#205), Safar's train and its gaps are background that runs under play (#214), and Safar's fall has
  // Safar's own, longer flop hold (#215), as has Tyohar's blast (#225). Tyohar's firework frame, first waits and
  // gaps are background too (#224). The slower Safar and Tyohar beats have their own holds (#236), and a flop or
  // solve cuts the monkey's run short. Cricket's and Filmy's fail beat has their own hold too (#239).
  const named: readonly string[] = ['failBeatMs', 'winBeatMs', 'undoHoldMs', 'safarTrainRunMs', 'safarTrainGapMinMs', 'safarTrainGapMaxMs', 'safarFailBeatMs', 'tyoharFailBeatMs', 'khanaFailBeatMs', 'fireworkFrameMs', 'fireworkFirstLeftMs', 'fireworkFirstRightMs', 'fireworkGapMinMs', 'fireworkGapMaxMs', 'safarWinBeatMs', 'tyoharWinBeatMs', 'khanaWinBeatMs', 'tyoharFailSparksGoneMs', 'tyoharRunMs'];
  const categories = [...new Set(ALL_WORDS.map((w) => w.category))];
  const shortestHold = Math.min(...categories.map((c) => flopDelayMs(c, true)));

  it('fits every beat inside the game holds', () => {
    const longest = Math.max(...keys.filter((k) => !loops.includes(k) && !named.includes(k)).map((k) => MOTION[k]));
    expect(longest).toBeLessThanOrEqual(Math.min(SOLVED_PAUSE_MS, shortestHold));
  });

  it('plays the win beat inside the solved pause (#205)', () => {
    expect(MOTION.winBeatMs).toBeLessThanOrEqual(SOLVED_PAUSE_MS);
    for (const c of categories) expect(MOTION.winBeatMs).toBeLessThanOrEqual(solvedPauseMs(c, false));
  });

  it("plays Cricket's and Filmy's fail beat through the whole of their flop hold (#116, #239)", () => {
    expect([MOTION.failBeatMs, flopDelayMs('cricket'), flopDelayMs('filmy')]).toEqual([1200, 1200, 1200]);
  });

  it("plays Safar's fall through the whole of Safar's flop hold (#215)", () => {
    expect(MOTION.safarFailBeatMs).toBe(flopDelayMs('safar'));
  });

  it("plays Tyohar's blast through the whole of Tyohar's flop hold (#225)", () => {
    expect(MOTION.tyoharFailBeatMs).toBe(flopDelayMs('tyohar'));
  });

  it("plays Khana's blast through the whole of Khana's flop hold, no longer under reduce motion (#249)", () => {
    expect([MOTION.khanaFailBeatMs, flopDelayMs('khana'), flopDelayMs('khana', true)]).toEqual([2000, 2000, 900]);
  });

  // A part may make several cycles in a round: filmyMotion.test.tsx holds each of those to a second too.
  it('keeps every loop round a second or longer: four backgrounds, five themes of four stages and the two loading loops (#189, #192, #203, #213, #223, #248, #113)', () => {
    expect(loops).toHaveLength(26);
    for (const k of loops) expect(MOTION[k]).toBeGreaterThanOrEqual(1000);
  });

  it('plays a stage change within half a second outside Safar, Tyohar and Khana (#189)', () => {
    expect(MOTION.stageChangeMs).toBeLessThanOrEqual(500);
    expect(MOTION.lastLifeChangeMs).toBeLessThanOrEqual(500);
  });

  it('splits the whole fail beat into its frames, and fades it in time under reduce motion (#189)', () => {
    expect(FAIL_BEAT.reduce((sum, f) => sum + f.share, 0)).toBeCloseTo(1);
    for (const c of categories) expect(MOTION.failHoldReducedMs + MOTION.reducedFadeMs).toBeLessThanOrEqual(flopDelayMs(c, true));
  });

  it('waits 300 ms before a loading state, then keeps it as long, fading it in over 150 ms (#113)', () => {
    expect([MOTION.loadingDelayMs, MOTION.loadingHoldMs, MOTION.loadingFadeMs]).toEqual([300, 300, 150]);
    expect([MOTION.spinnerLoopMs, MOTION.scarfLoopMs]).toEqual([1000, 2400]);
  });

  it('keeps the relief beat within 400ms', () => {
    expect(MOTION.reliefMs).toBeLessThanOrEqual(400);
  });

  it('splits the whole last-life pulse into two beats that end at rest', () => {
    expect(LAST_LIFE_PULSE.reduce((sum, s) => sum + s.share, 0)).toBeCloseTo(1);
    expect(LAST_LIFE_PULSE.map((s) => s.scale)).toEqual([1.05, 1, 1.03, 1]);
  });

  it('makes the reduced fade shorter than the motion it replaces', () => {
    expect(MOTION.reducedFadeMs).toBeLessThan(MOTION.stampDropMs);
  });
});

// design/source/SlowerScenes.md (#236).
describe('the slower Safar and Tyohar timings', () => {
  it.each([
    ['safar', 2000, 2400, MOTION.safarFailBeatMs, MOTION.safarWinBeatMs],
    ['tyohar', 2000, 2200, MOTION.tyoharFailBeatMs, MOTION.tyoharWinBeatMs],
  ] as const)('hold %s for as long as its beats: %i and %i ms', (category, flop, win, failBeat, winBeat) => {
    expect([failBeat, flopDelayMs(category)]).toEqual([flop, flop]);
    expect([winBeat, solvedPauseMs(category, false)]).toEqual([win, win]);
    // Reduce motion: no longer than before.
    expect([flopDelayMs(category, true), solvedPauseMs(category, true)]).toEqual([1200, 1100]);
  });

  it("hold a solved khana word for its win (#250), and no longer than before under reduce motion", () => {
    expect([MOTION.khanaWinBeatMs, solvedPauseMs('khana', false), solvedPauseMs('khana', true)]).toEqual([2400, 2400, 1100]);
  });

  // #239: only the loss is slower, and under reduce motion nothing waits longer.
  it.each(['cricket', 'filmy'] as const)('hold a lost %s word for 1200 ms, and leave the rest as it was', (category) => {
    expect([flopDelayMs(category), flopDelayMs(category, true)]).toEqual([1200, 900]);
    expect([solvedPauseMs(category, false), solvedPauseMs(category, true)]).toEqual([1100, 1100]);
  });

  it('halve the speed of a stage change, and the number of fireworks', () => {
    expect([MOTION.unhurriedStageChangeMs, MOTION.unhurriedLastLifeChangeMs]).toEqual([800, 900]);
    expect([MOTION.stageChangeMs, MOTION.lastLifeChangeMs, MOTION.reliefMs, MOTION.winBeatMs]).toEqual([400, 450, 360, 1100]);
    expect([MOTION.fireworkFirstLeftMs, MOTION.fireworkFirstRightMs]).toEqual([600, 4600]);
    expect([MOTION.fireworkGapMinMs, MOTION.fireworkGapMaxMs]).toEqual([3000, 7800]);
  });

  it.each([
    ['fall', SAFAR_FALL_TIMES, MOTION.safarFailBeatMs, [[100, 250], [410, 802], [640, 1172], [980, 1673], [1200, 2000]]],
    ['blast', TYOHAR_BLAST_TIMES, MOTION.tyoharFailBeatMs, [[180, 397], [460, 829], [640, 1114], [890, 1512], [1180, 1968]]],
    ['Safar win', SAFAR_WIN_TIMES, MOTION.safarWinBeatMs, [[30, 75], [60, 150], [190, 475], [380, 950], [880, 1850]]],
    ['Tyohar win', TYOHAR_WIN_TIMES, MOTION.tyoharWinBeatMs, [[60, 120], [220, 440], [520, 1040], [1100, 2200]]],
  ] as const)('move the %s keys as the sheet does, to the end of the beat', (_, table, beat, moments) => {
    expect(moments.map(([old]) => warpAt(table, old))).toEqual(moments.map(([, now]) => now));
    expect(table[table.length - 1][1]).toBe(beat);
  });

  it('move keys and channel stops alike, and leave poses and eases as they are', () => {
    const table = [[0, 0], [100, 300], [200, 400]] as const;
    expect(
      warpTracks(
        { a: { pivot: [1, 2], keys: [[50, { x: 3 }, 'in'], [150, {}]] }, b: { channels: { o: [[100, 1, 'step']] } } },
        table,
      ),
    ).toEqual({ a: { pivot: [1, 2], keys: [[150, { x: 3 }, 'in'], [350, {}]] }, b: { channels: { o: [[300, 1, 'step']] } } });
  });
});

const SRC = path.resolve(__dirname, '../..');
const SCANNED = ['components', 'hooks', 'screens', 'app', 'themes/scenes'].map((d) => path.join(SRC, d));

/** Numeric-literal durations: `.duration(300)`, `delay: 120`, `withTiming(x, { duration: 200 })`, `transitionDuration: 300`. */
const LITERAL_DURATION = [
  /\.(?:duration|delay)\(\s*\d/,
  /\bduration\s*:\s*\d/,
  /\bwithDelay\(\s*\d/,
  /\b(?:transition|animation)Duration\s*:\s*['"]?\d/,
];
const STALE_REANIMATED_SETTING = /\b(?:useReducedMotion|ReducedMotionConfig)\b/;

function sourceFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === '__tests__' || e.name === 'ported' ? [] : sourceFiles(full);
    return /\.tsx?$/.test(e.name) ? [full] : [];
  });
}

/** The source without comments, so a doc comment may name what it forbids. */
const code = (file: string) => fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');

/**
 * `setTimeout(...)` / `setInterval(...)` calls whose last top-level argument is a number literal. Each call is
 * walked to its matching `)`, so a block-body callback with `;` inside, or a nested call, cannot hide the delay.
 */
function hasLiteralTimerDelay(text: string): boolean {
  const starts = text.matchAll(/\bset(?:Timeout|Interval)\s*\(/g);
  for (const m of starts) {
    let depth = 1;
    let lastArgStart = -1;
    let sawComma = false;
    let quote = '';
    let i = m.index + m[0].length;
    let argStart = i;
    for (; i < text.length && depth > 0; i++) {
      const ch = text[i];
      if (quote) {
        if (ch === '\\') i++;
        else if (ch === quote) quote = '';
      } else if (ch === '"' || ch === "'" || ch === '`') quote = ch;
      else if (ch === '(' || ch === '[' || ch === '{') depth++;
      else if (ch === ')' || ch === ']' || ch === '}') {
        depth--;
        if (depth === 0) lastArgStart = argStart;
      } else if (ch === ',' && depth === 1) {
        sawComma = true;
        argStart = i + 1;
      }
    }
    if (depth === 0 && sawComma && /^\s*\d/.test(text.slice(lastArgStart, i - 1))) return true;
  }
  return false;
}

/** The rules a source text breaks (empty when it is clean). */
const literalDurationsIn = (text: string) => [
  ...LITERAL_DURATION.filter((re) => re.test(text)).map((re) => re.source),
  ...(hasLiteralTimerDelay(text) ? ['set(Timeout|Interval) with a number literal'] : []),
];

describe('motion guard', () => {
  it('scans real files', () => {
    expect(SCANNED.flatMap(sourceFiles).length).toBeGreaterThan(10);
  });

  it('flags a numeric-literal duration (so the check is not vacuous)', () => {
    expect(literalDurationsIn('ZoomIn.duration(300)')).toHaveLength(1);
    expect(literalDurationsIn('FadeIn.delay( 50 )')).toHaveLength(1);
    expect(literalDurationsIn('withTiming(1, { duration: 200 })')).toHaveLength(1);
    expect(literalDurationsIn('withDelay(100, x)')).toHaveLength(1);
    expect(literalDurationsIn('setTimeout(() => go(), 500)')).toHaveLength(1);
    expect(literalDurationsIn('ZoomIn.duration(MOTION.tilePopMs)')).toHaveLength(0);
    expect(literalDurationsIn('setTimeout(() => go(), FLOP_DELAY_MS)')).toHaveLength(0);
    expect(literalDurationsIn('{ duration: ms, reduceMotion: x }')).toHaveLength(0);
  });

  it('flags the timer and CSS shapes a later child is likely to write', () => {
    // A block-body callback, with `;` inside, over several lines.
    expect(literalDurationsIn("setTimeout(() => {\n  console.log('x');\n  go();\n}, 400);")).toHaveLength(1);
    expect(literalDurationsIn('setInterval(tick, 500)')).toHaveLength(1);
    expect(literalDurationsIn('setInterval(() => { a(); b(); }, 1_000)')).toHaveLength(1);
    expect(literalDurationsIn('<View style={{ transitionDuration: 300 }} />')).toHaveLength(1);
    expect(literalDurationsIn("<View style={{ animationDuration: '300ms' }} />")).toHaveLength(1);
  });

  it('lets timers and CSS durations through when they use a named duration', () => {
    expect(literalDurationsIn('setTimeout(fn, MOTION.tilePopMs)')).toHaveLength(0);
    expect(literalDurationsIn('setTimeout(() => {\n  a();\n  b(1, 2);\n}, FLOP_DELAY_MS);')).toHaveLength(0);
    expect(literalDurationsIn('setInterval(() => tick(0), MOTION.stampDropMs)')).toHaveLength(0);
    expect(literalDurationsIn('setTimeout(fn)')).toHaveLength(0);
    expect(literalDurationsIn('{ transitionDuration: MOTION.reducedFadeMs }')).toHaveLength(0);
    expect(literalDurationsIn('{ animationDuration: `${MOTION.stampDropMs}ms` }')).toHaveLength(0);
  });

  it('has no numeric-literal duration in components, hooks, screens, routes or scenes', () => {
    const offenders = SCANNED.flatMap(sourceFiles)
      .filter((f) => literalDurationsIn(code(f)).length > 0)
      .map((f) => path.relative(SRC, f));
    expect(offenders).toEqual([]);
  });

  it('flags Reanimated\'s start-up-only reduce-motion setting', () => {
    expect(STALE_REANIMATED_SETTING.test("import { useReducedMotion } from 'react-native-reanimated';")).toBe(true);
    expect(STALE_REANIMATED_SETTING.test('<ReducedMotionConfig mode="never" />')).toBe(true);
    expect(STALE_REANIMATED_SETTING.test('useReduceMotion()')).toBe(false);
  });

  it('never uses useReducedMotion or ReducedMotionConfig anywhere in src', () => {
    const offenders = sourceFiles(SRC)
      .filter((f) => STALE_REANIMATED_SETTING.test(code(f)))
      .map((f) => path.relative(SRC, f));
    expect(offenders).toEqual([]);
  });
});
