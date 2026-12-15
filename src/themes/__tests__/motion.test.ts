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

import { FLOP_DELAY_MS, SOLVED_PAUSE_MS } from '@/game/config';

import { MOTION } from '../motion';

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

  it('fits every beat inside the game holds', () => {
    const longest = Math.max(...Object.values(MOTION));
    expect(longest).toBeLessThanOrEqual(Math.min(SOLVED_PAUSE_MS, FLOP_DELAY_MS));
  });

  it('makes the reduced fade shorter than the motion it replaces', () => {
    expect(MOTION.reducedFadeMs).toBeLessThan(MOTION.stampDropMs);
  });
});

const SRC = path.resolve(__dirname, '../..');
const SCANNED = ['components', 'hooks', 'screens', 'app', 'themes/scenes'].map((d) => path.join(SRC, d));

/** Numeric-literal durations: `.duration(300)`, `delay: 120`, `withTiming(x, { duration: 200 })`, `setTimeout(fn, 500)`. */
const LITERAL_DURATION = [
  /\.(?:duration|delay)\(\s*\d/,
  /\bduration\s*:\s*\d/,
  /\bwithDelay\(\s*\d/,
  /\bsetTimeout\([^;]*?,\s*\d[\d_.]*\s*\)/,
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

const literalDurationsIn = (text: string) => LITERAL_DURATION.filter((re) => re.test(text));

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
