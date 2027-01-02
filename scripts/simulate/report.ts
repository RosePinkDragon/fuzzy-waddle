/**
 * Turns a batch of run records into the numbers #33 needs, flags settings that
 * need care, and renders them as text or JSON. There are no timestamps and every
 * number has a fixed format, so the same inputs print the same report.
 */
import { lettersOf } from '@/game/answer';
import { DIFFICULTY_ORDER, DIFFICULTY_RULES, INCLUDE_DRAFT_WORDS, LIVES_MARKS, POWER_UP_SLOTS } from '@/game/config';
import { tierForLevel } from '@/game/difficulty';
import { defaultGameConfig, type GameConfig } from '@/game/gameConfig';
import { UNDO } from '@/game/powerUps';
import type { AdaptiveRule, AdventureDraw, CategoryRule, CategoryWeights } from '@/game/adventure';
import { CATEGORIES } from '@/game/runSnapshot';
import type { CategoryId, Difficulty, TierStep } from '@/game/types';

import { configIdentity } from './rules';
import type { BatchResult, RunRecord } from './simulate';

export const BANNER = 'ASSUMPTIONS — NOT PLAYER DATA';
const BANNER_NOTE =
  'The players below are simulated from the assumptions listed here. They are not observed behaviour, ' +
  'and a result here does not prove a change is fun. Compare presets and policies before drawing conclusions.';

const SLOT_NAMES = ['Reveal', 'Extra Clue', 'Undo', 'Remove'];

/** What the CLI knows that the batch doesn't. */
export interface ReportContext {
  /** Short git SHA with `+dirty` when the tree has changes, or `unknown`. */
  gitSha: string;
  /** The config file path, or null for the live defaults. */
  configSource: string | null;
  /** Where the cap came from: the computed default or the `--cap` flag. */
  capSource: 'default' | '--cap';
  /** Show club rows down to at least this ladder position (a comparison gives both sides the same depth). */
  clubDepth?: number;
}

export interface Header {
  banner: string;
  player: { name: string; lines: readonly string[] };
  policy: { name: string; triggers: readonly string[] };
  theme: string;
  difficulty: string;
  /** Classic only: the rules tier it plays and the level schedule it ran, so a saved report says what produced it. */
  classic?: { rules: Difficulty; schedule: readonly TierStep[] };
  /** Adventure only: the rules tier it plays and the draw rule it ran (calibration, then one of `schedule` or `adaptive`). */
  adventure?: {
    rules: Difficulty;
    calibration: AdventureDraw['calibration'];
    categories?: CategoryWeights;
    schedule?: readonly TierStep[];
    adaptive?: AdaptiveRule;
    byCategory?: CategoryRule;
    keep: number;
  };
  bags: string;
  cap: number;
  capSource: string;
  runs: number;
  seed: number;
  gitSha: string;
  config: string;
  /** Settings that differ from the live defaults, as `path=value`. */
  configChanges: string[];
  /** The full validated config that was simulated. */
  configValues: GameConfig;
  pool: { size: number; drafts: number; includeDrafts: boolean };
  flags: string[];
}

export interface ClubRow {
  /** Ladder position. Row `i` covers the stretch that ends in club `i`. */
  index: number;
  crore: number;
  hits: number;
  atRisk: number;
  reached: number;
  reachedPct: number;
  lost: number;
  censored: number;
  /** reached / (reached + lost). Censored runs are left out. Null when nobody reached or lost. */
  survival: number | null;
  bossAttempts: number;
  bossWins: number;
  bossLosses: number;
  misses: number;
  missesPerRun: number | null;
  undos: number;
  livesAtBoss: number | null;
  stockAtBoss: (number | null)[];
}

export interface Spread {
  p10: number | null;
  p50: number | null;
  p90: number | null;
}

/** One level band of a Classic or Adventure run: how many words were drawn at those levels, and from which tiers. */
export interface BandRow {
  band: string;
  draws: number;
  /** Words drawn per tier. */
  counts: Record<Difficulty, number>;
  /** Share of the band's draws per tier; null when nothing was drawn at those levels. */
  shares: Record<Difficulty, number | null>;
  /** Adventure only: the average run score as the band's words were drawn. */
  score?: number | null;
}

/** Classic only: the tier mix by level band and how often the early levels left the schedule. */
export interface ClassicSummary {
  bands: BandRow[];
  /** Non-boss draws in the first band from a tier other than the scheduled one. */
  offSchedule: { draws: number; of: number; share: number | null; runs: number };
}

/** The share of the words drawn that each category got, over every level or one band of them. */
export interface CategoryRow {
  band: string;
  draws: number;
  /** Null when nothing was drawn at those levels. */
  shares: Record<CategoryId, number | null>;
}

/** Of the runs that drew at least `by` words, how many had every category at least `each` times in the first `by`. */
export interface CoverageRow {
  each: number;
  by: number;
  runs: number;
  met: number;
  share: number | null;
}

/** Adventure only: the tier mix by level band, the category mix, coverage, and how the category rule played out. */
export interface AdventureSummary {
  bands: BandRow[];
  /** Overall (`all`), then the first level band. */
  categoryMix: CategoryRow[];
  /** Words drawn in the same category as the word before (`of` counts every word after a run's first). */
  backToBack: { draws: number; of: number; share: number | null; runs: number };
  /** Distinct categories a run drew from. */
  categoriesPerRun: { mean: number | null; median: number | null };
  coverage: CoverageRow[];
}

/** Where runs end: the runs lost on a level in this band, as a share of all runs. Capped runs are in no band. */
export interface EndRow {
  band: string;
  lost: number;
  share: number;
}

export interface Healing {
  /** Lives per run from the refund after a solved word, and lives per run that refund lost at full lives. */
  refundPerRun: number;
  wastedPerRun: number;
  wastedShare: number | null;
  /** Boss wins per run, and lives per run they restored. */
  bossWinsPerRun: number;
  refilledPerRun: number;
}

export interface Summary {
  header: Header;
  outcomes: { lost: number; capped: number };
  hits: Spread;
  wordsAtLoss: Spread;
  clubs: ClubRow[];
  powerUps: { earnedPerRun: number[]; usedPerRun: number[]; usedTotal: number[] };
  repeats: { mean: number; max: number };
  endings: EndRow[];
  healing: Healing;
  /** Share of the words drawn (after the first run) that the run before also drew. */
  seenInPreviousRun: number | null;
  remove: { uses: number; avgRemoved: number | null; shareShort: number | null; asked: number };
  boss: { draws: number; shareSmallBag: number | null; candidates: number };
  /** Present only when a Classic schedule was simulated, so the report for Easy, Medium and Hard is unchanged. */
  classic?: ClassicSummary;
  /** Present only when an Adventure run was simulated, so every other report is unchanged. */
  adventure?: AdventureSummary;
}

interface Band {
  label: string;
  from: number;
  to: number;
}

/** Adventure's report bands, the same under both later rules so the two compare: calibration, then each odds band. */
const ADVENTURE_BANDS: readonly TierStep[] = [
  { from: 1, tier: 'easy' },
  { from: 11, tier: 'medium' },
  { from: 21, tier: 'hard' },
];

/** The owner's coverage aim (#243), fixed for every word rule so they compare. */
const COVERAGE_MARKS = [
  { each: 1, by: 10 },
  { each: 2, by: 20 },
];

/** One level band per step of the schedule given; the first is also the window for off-schedule draws. */
function bandsOf(steps: readonly TierStep[]): Band[] {
  return steps.map(({ from }, i) => {
    const to = i + 1 < steps.length ? steps[i + 1].from - 1 : Infinity;
    return { label: to === Infinity ? `${from}+` : `${from}-${to}`, from, to };
  });
}

/** Fixed level bands, whatever the ladder, so two ladders compare. */
const END_BANDS: readonly (readonly [number, number])[] = [[1, 5], [6, 10], [11, 20], [21, 35], [36, 55], [56, Infinity]];

const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const ratio = (a: number, b: number) => (b === 0 ? null : r6(a / b));
const maxOf = (xs: number[]) => xs.reduce((m, x) => Math.max(m, x), 0);
const mean = (xs: number[]) => (xs.length ? r6(xs.reduce((s, x) => s + x, 0) / xs.length) : null);

/** Nearest-rank percentile of an ascending list. */
function nearestRank(sorted: number[], p: number): number | null {
  if (!sorted.length) return null;
  return sorted[Math.max(1, Math.ceil((p / 100) * sorted.length)) - 1];
}

function spread(values: number[]): Spread {
  const sorted = [...values].sort((a, b) => a - b);
  return { p10: nearestRank(sorted, 10), p50: nearestRank(sorted, 50), p90: nearestRank(sorted, 90) };
}

/** The validated config's differences from the live defaults, as `path=value` (empty for `current`). */
export function configChanges(config: GameConfig): string[] {
  const out: string[] = [];
  const diff = (path: string, a: unknown, b: unknown) => {
    if (JSON.stringify(a) !== JSON.stringify(b)) out.push(`${path}=${JSON.stringify(b)}`);
  };
  for (const d of Object.keys(config.lives) as (keyof GameConfig['lives'])[]) diff(`lives.${d}`, defaultGameConfig.lives[d], config.lives[d]);
  diff('livesBackOnSolve', defaultGameConfig.livesBackOnSolve, config.livesBackOnSolve);
  diff('ladder', defaultGameConfig.ladder, config.ladder);
  for (const k of ['gapGrowth', 'croreSteps', 'croreEvery'] as const) {
    diff(`ladderExtension.${k}`, defaultGameConfig.ladderExtension[k], config.ladderExtension[k]);
  }
  diff('startPowerUps', defaultGameConfig.startPowerUps, config.startPowerUps);
  diff('milestoneReward.slot', defaultGameConfig.milestoneReward.slot, config.milestoneReward.slot);
  diff('milestoneReward.amount', defaultGameConfig.milestoneReward.amount, config.milestoneReward.amount);
  diff('removeWrongCount', defaultGameConfig.removeWrongCount, config.removeWrongCount);
  diff('bossCandidates', defaultGameConfig.bossCandidates, config.bossCandidates);
  return out;
}

/** The deepest club any run entered (0 when none did). */
export function deepestClub(result: BatchResult): number {
  return maxOf(result.records.map((r) => r.clubs));
}

function buildHeader(result: BatchResult, ctx: ReportContext): Header {
  const o = result.options;
  const cfg = o.rules.config;
  const flags: string[] = [];

  const locked = DIFFICULTY_RULES[o.difficulty].locked;
  if (cfg.lives[o.difficulty] + locked !== LIVES_MARKS) {
    flags.push(
      `lives.${o.difficulty} ${cfg.lives[o.difficulty]} + locked ${locked} is not ${LIVES_MARKS} sign marks: needs a lives-sign (locked) change to ship`,
    );
  }
  const maxWrong = maxOf(o.pool.words.map((w) => 26 - lettersOf(w.answer).size));
  if (cfg.removeWrongCount >= maxWrong) {
    flags.push(
      `removeWrongCount ${cfg.removeWrongCount} is at least the wrong letters available (at most ${maxWrong} in this pool): saturated: has no further effect`,
    );
  }
  if (cfg.bossCandidates >= o.pool.ids.length) {
    flags.push(
      `bossCandidates ${cfg.bossCandidates} is at least the full bag (${o.pool.ids.length} words): saturated: has no further effect`,
    );
  }

  return {
    banner: BANNER,
    player: { name: o.player.name, lines: o.player.describe },
    policy: { name: o.policy.name, triggers: o.policy.triggers },
    theme: o.adventure ? 'all (Adventure)' : o.theme,
    difficulty: o.adventure ? 'adventure' : o.schedule ? 'classic' : o.difficulty,
    ...(o.schedule ? { classic: { rules: o.difficulty, schedule: o.schedule } } : {}),
    ...(o.adventure
      ? {
          adventure: {
            rules: o.difficulty,
            calibration: o.adventure.calibration,
            ...(o.adventure.categories ? { categories: o.adventure.categories } : {}),
            ...(o.adventure.after.kind === 'adaptive' ? { adaptive: o.adventure.after } : { schedule: o.adventure.after.steps }),
            ...(o.adventure.byCategory ? { byCategory: o.adventure.byCategory } : {}),
            keep: o.adventure.keep,
          },
        }
      : {}),
    bags: o.bags,
    cap: o.cap,
    capSource: ctx.capSource,
    runs: o.runs,
    seed: o.seed,
    gitSha: ctx.gitSha,
    config: configIdentity(ctx.configSource, cfg),
    configChanges: configChanges(cfg),
    configValues: cfg,
    pool: {
      size: o.pool.ids.length,
      drafts: o.pool.words.filter((w) => w.status === 'draft').length,
      includeDrafts: INCLUDE_DRAFT_WORDS,
    },
    flags,
  };
}

function clubRows(result: BatchResult, minDepth: number): ClubRow[] {
  const { records, options } = result;
  const { ladder } = options.rules;
  const deepest = Math.max(deepestClub(result), minDepth);
  const rows: ClubRow[] = [];
  for (let i = 0; i <= deepest; i += 1) {
    const club = ladder.clubAt(i);
    const atRisk = records.filter((r) => r.clubs >= i).length;
    const reached = records.filter((r) => r.clubs >= i + 1).length;
    const lost = records.filter((r) => r.outcome === 'lost' && r.clubs === i).length;
    const censored = records.filter((r) => r.outcome === 'capped' && r.clubs === i).length;
    const bosses = records.flatMap((r) => r.bosses).filter((b) => b.club === i);
    const misses = records.reduce((s, r) => s + (r.misses[i] ?? 0), 0);
    rows.push({
      index: i,
      crore: club.crore,
      hits: club.hits,
      atRisk,
      reached,
      reachedPct: r6(reached / records.length),
      lost,
      censored,
      survival: ratio(reached, reached + lost),
      bossAttempts: bosses.length,
      bossWins: bosses.filter((b) => b.won).length,
      bossLosses: bosses.filter((b) => !b.won).length,
      misses,
      missesPerRun: ratio(misses, atRisk),
      undos: records.reduce((s, r) => s + r.uses.filter((u) => u.slot === UNDO && u.interval === i).length, 0),
      livesAtBoss: mean(bosses.map((b) => b.livesLeft)),
      stockAtBoss: Array.from({ length: POWER_UP_SLOTS }, (_, s) => mean(bosses.map((b) => b.stock[s]))),
    });
  }
  return rows;
}

function bandRows(records: readonly RunRecord[], bands: readonly Band[]): BandRow[] {
  return bands.map(({ label, from, to }): BandRow => {
    const counts: Record<Difficulty, number> = { easy: 0, medium: 0, hard: 0 };
    for (const r of records) r.levels.forEach((level, i) => level >= from && level <= to && (counts[r.tiers[i]] += 1));
    const draws = DIFFICULTY_ORDER.reduce((t, d) => t + counts[d], 0);
    const shares = Object.fromEntries(DIFFICULTY_ORDER.map((d) => [d, ratio(counts[d], draws)])) as BandRow['shares'];
    return { band: label, draws, counts, shares };
  });
}

function categoryMix(records: readonly RunRecord[], first: Band): CategoryRow[] {
  const rows = [{ label: 'all', from: 1, to: Infinity }, first];
  return rows.map(({ label, from, to }): CategoryRow => {
    const drawn = records.flatMap((r) => r.categories.filter((_, i) => r.levels[i] >= from && r.levels[i] <= to));
    const shares = Object.fromEntries(CATEGORIES.map((c) => [c, ratio(drawn.filter((d) => d === c).length, drawn.length)]));
    return { band: label, draws: drawn.length, shares: shares as CategoryRow['shares'] };
  });
}

function adventureSummary(result: BatchResult): AdventureSummary | undefined {
  const { adventure } = result.options;
  if (!adventure) return undefined;
  const { records } = result;
  const bands = bandsOf(ADVENTURE_BANDS);
  const same = records.map((r) => r.categories.filter((c, i) => i > 0 && c === r.categories[i - 1]).length);
  const of = records.reduce((t, r) => t + Math.max(0, r.categories.length - 1), 0);
  const draws = same.reduce((t, n) => t + n, 0);
  const distinct = records.map((r) => new Set(r.categories).size);
  return {
    bands: bandRows(records, bands).map((row, i) => {
      const { from, to } = bands[i];
      const scores = records.flatMap((r) => (r.scores ?? []).filter((_, w) => r.levels[w] >= from && r.levels[w] <= to));
      return { ...row, score: mean(scores) };
    }),
    categoryMix: categoryMix(records, bands[0]),
    backToBack: { draws, of, share: ratio(draws, of), runs: same.filter((n) => n > 0).length },
    categoriesPerRun: { mean: mean(distinct), median: spread(distinct).p50 },
    coverage: COVERAGE_MARKS.map(({ each, by }) => {
      const reached = records.filter((r) => r.categories.length >= by);
      const met = reached.filter((r) => CATEGORIES.every((c) => r.categories.slice(0, by).filter((d) => d === c).length >= each)).length;
      return { each, by, runs: reached.length, met, share: ratio(met, reached.length) };
    }),
  };
}

function classicSummary(result: BatchResult): ClassicSummary | undefined {
  const { records, options } = result;
  const schedule = options.schedule;
  if (!schedule) return undefined;
  const bands = bandsOf(schedule);
  let of = 0;
  let off = 0;
  let runs = 0;
  for (const r of records) {
    const boss = new Set(r.bosses.map((b) => b.wordIndex));
    let hit = false;
    r.levels.forEach((level, i) => {
      if (level > bands[0].to || boss.has(i)) return;
      of += 1;
      if (r.tiers[i] !== tierForLevel(schedule, level)) {
        off += 1;
        hit = true;
      }
    });
    if (hit) runs += 1;
  }
  return { bands: bandRows(records, bands), offSchedule: { draws: off, of, share: ratio(off, of), runs } };
}

/** The level a lost run ended on is its hits plus one. */
function endRows(records: readonly RunRecord[]): EndRow[] {
  return END_BANDS.map(([from, to]) => {
    const lost = records.filter((r) => r.outcome === 'lost' && r.hits + 1 >= from && r.hits + 1 <= to).length;
    return { band: to === Infinity ? `${from}+` : `${from}-${to}`, lost, share: r6(lost / records.length) };
  });
}

function healing(records: readonly RunRecord[]): Healing {
  const total = (f: (r: RunRecord) => number) => records.reduce((s, r) => s + f(r), 0);
  const per = (x: number) => r6(x / records.length);
  const given = total((r) => r.refund.given);
  const wasted = total((r) => r.refund.wasted);
  return {
    refundPerRun: per(given),
    wastedPerRun: per(wasted),
    wastedShare: ratio(wasted, given + wasted),
    bossWinsPerRun: per(total((r) => r.bosses.filter((b) => b.won).length)),
    refilledPerRun: per(total((r) => r.refilled)),
  };
}

function seenInPreviousRun(records: readonly RunRecord[]): number | null {
  let seen = 0;
  let of = 0;
  records.slice(1).forEach((r, i) => {
    const before = new Set(records[i].wordIds);
    of += r.wordIds.length;
    seen += r.wordIds.filter((id) => before.has(id)).length;
  });
  return ratio(seen, of);
}

export function summarize(result: BatchResult, ctx: ReportContext): Summary {
  const { records, options } = result;
  const n = records.length;
  const lostRuns = records.filter((r) => r.outcome === 'lost');
  const uses = records.flatMap((r: RunRecord) => r.uses);
  const removes = uses.filter((u) => u.slot === 3);
  const asked = options.rules.config.removeWrongCount;
  const bossDraws = records.flatMap((r) => r.bosses);
  const earned = Array.from({ length: POWER_UP_SLOTS }, (_, s) => records.reduce((t, r) => t + (r.earned[s] ?? 0), 0));
  const usedTotal = Array.from({ length: POWER_UP_SLOTS }, (_, s) => uses.filter((u) => u.slot === s).length);

  return {
    header: buildHeader(result, ctx),
    outcomes: { lost: lostRuns.length, capped: n - lostRuns.length },
    hits: spread(records.map((r) => r.hits)),
    wordsAtLoss: spread(lostRuns.map((r) => r.words)),
    clubs: clubRows(result, ctx.clubDepth ?? 0),
    powerUps: {
      earnedPerRun: earned.map((e) => r6(e / n)),
      usedPerRun: usedTotal.map((u) => r6(u / n)),
      usedTotal,
    },
    repeats: { mean: r6(records.reduce((s, r) => s + r.repeats, 0) / n), max: maxOf(records.map((r) => r.repeats)) },
    endings: endRows(records),
    healing: healing(records),
    seenInPreviousRun: seenInPreviousRun(records),
    remove: {
      uses: removes.length,
      avgRemoved: mean(removes.map((u) => u.removed ?? 0)),
      shareShort: ratio(removes.filter((u) => (u.removed ?? 0) < asked).length, removes.length),
      asked,
    },
    boss: {
      draws: bossDraws.length,
      shareSmallBag: ratio(bossDraws.filter((b) => b.bagSize <= options.rules.config.bossCandidates).length, bossDraws.length),
      candidates: options.rules.config.bossCandidates,
    },
    ...(options.schedule ? { classic: classicSummary(result) } : {}),
    ...(options.adventure ? { adventure: adventureSummary(result) } : {}),
  };
}

// ---------------------------------------------------------------------------
// Metric rows, shared by the text report and the comparison.

type Kind = 'int' | 'pct' | 'num';
export interface Metric {
  key: string;
  label: string;
  kind: Kind;
  value: number | null;
}

/** Every scalar in the summary, in print order. */
export function metrics(s: Summary): Metric[] {
  const m: Metric[] = [];
  const add = (key: string, label: string, kind: Kind, value: number | null) => m.push({ key, label, kind, value });
  add('lost', 'runs lost (out of lives)', 'int', s.outcomes.lost);
  add('capped', 'runs capped (still alive at the cap, censored)', 'int', s.outcomes.capped);
  add('hits.p10', 'hits p10', 'int', s.hits.p10);
  add('hits.p50', 'hits p50', 'int', s.hits.p50);
  add('hits.p90', 'hits p90', 'int', s.hits.p90);
  add('wordsAtLoss.p10', 'words at loss p10', 'int', s.wordsAtLoss.p10);
  add('wordsAtLoss.p50', 'words at loss p50', 'int', s.wordsAtLoss.p50);
  add('wordsAtLoss.p90', 'words at loss p90', 'int', s.wordsAtLoss.p90);
  for (const c of s.clubs) {
    const p = `club${c.index}`;
    const name = `club ${c.index + 1}`;
    add(`${p}.reachedPct`, `${name} runs reaching`, 'pct', c.reachedPct);
    add(`${p}.atRisk`, `${name} runs at risk`, 'int', c.atRisk);
    add(`${p}.lost`, `${name} interval lost`, 'int', c.lost);
    add(`${p}.censored`, `${name} interval censored`, 'int', c.censored);
    add(`${p}.survival`, `${name} conditional survival`, 'pct', c.survival);
    add(`${p}.bossAttempts`, `${name} boss attempts`, 'int', c.bossAttempts);
    add(`${p}.bossWins`, `${name} boss wins`, 'int', c.bossWins);
    add(`${p}.bossLosses`, `${name} boss losses`, 'int', c.bossLosses);
    add(`${p}.missesPerRun`, `${name} misses per run at risk`, 'num', c.missesPerRun);
    add(`${p}.undos`, `${name} undos`, 'int', c.undos);
    add(`${p}.livesAtBoss`, `${name} lives left at boss start`, 'num', c.livesAtBoss);
    c.stockAtBoss.forEach((v, slot) => add(`${p}.stock${slot}`, `${name} ${SLOT_NAMES[slot]} stock at boss start`, 'num', v));
  }
  s.powerUps.earnedPerRun.forEach((v, slot) => add(`earned${slot}`, `${SLOT_NAMES[slot]} earned per run`, 'num', v));
  s.powerUps.usedPerRun.forEach((v, slot) => add(`used${slot}`, `${SLOT_NAMES[slot]} used per run`, 'num', v));
  add('repeats.mean', 'repeats per run (mean)', 'num', s.repeats.mean);
  add('repeats.max', 'repeats per run (max)', 'int', s.repeats.max);
  for (const e of s.endings) add(`end.${e.band}`, `runs lost on levels ${e.band}`, 'pct', e.share);
  add('healing.refund', 'lives won back per run', 'num', s.healing.refundPerRun);
  add('healing.wasted', 'refund lives wasted at full lives per run', 'num', s.healing.wastedPerRun);
  add('healing.wastedShare', 'share of the refund wasted', 'pct', s.healing.wastedShare);
  add('healing.bossWins', 'boss wins per run', 'num', s.healing.bossWinsPerRun);
  add('healing.refilled', 'lives restored by boss wins per run', 'num', s.healing.refilledPerRun);
  add('repeats.previousRun', 'words also drawn in the previous run', 'pct', s.seenInPreviousRun);
  add('remove.avg', 'letters removed per Remove (average)', 'num', s.remove.avgRemoved);
  add('remove.short', 'Removes that took fewer than asked', 'pct', s.remove.shareShort);
  add('boss.smallBag', 'boss draws from a bag no bigger than bossCandidates', 'pct', s.boss.shareSmallBag);
  if (s.classic) {
    for (const b of s.classic.bands) for (const d of DIFFICULTY_ORDER) add(`classic.${b.band}.${d}`, `levels ${b.band} drawn from ${d}`, 'pct', b.shares[d]);
    add('classic.offSchedule', `levels ${s.classic.bands[0].band} draws off the schedule`, 'pct', s.classic.offSchedule.share);
  }
  if (s.adventure) {
    for (const b of s.adventure.bands) for (const d of DIFFICULTY_ORDER) add(`adventure.${b.band}.${d}`, `levels ${b.band} drawn from ${d}`, 'pct', b.shares[d]);
    for (const b of s.adventure.bands) add(`adventure.${b.band}.score`, `levels ${b.band} average run score`, 'num', b.score ?? null);
    for (const row of s.adventure.categoryMix) for (const c of CATEGORIES) add(`adventure.${row.band}.${c}`, `levels ${row.band} drawn from ${c}`, 'pct', row.shares[c]);
    add('adventure.backToBack', 'words in the same category as the one before', 'pct', s.adventure.backToBack.share);
    add('adventure.categories.mean', 'categories per run (mean)', 'num', s.adventure.categoriesPerRun.mean);
    add('adventure.categories.median', 'categories per run (median)', 'int', s.adventure.categoriesPerRun.median);
    for (const c of s.adventure.coverage) add(`adventure.coverage${c.by}`, `runs with every category ${c.each}+ times in the first ${c.by} words`, 'pct', c.share);
  }
  return m;
}

function fmt(value: number | null, kind: Kind): string {
  if (value === null) return '-';
  if (kind === 'int') return String(value);
  if (kind === 'pct') return `${(value * 100).toFixed(1)}%`;
  return value.toFixed(2);
}

function fmtDelta(a: number | null, b: number | null, kind: Kind): string {
  if (a === null || b === null) return '-';
  const d = r6(b - a);
  const sign = d > 0 ? '+' : '';
  if (kind === 'int') return `${sign}${d}`;
  if (kind === 'pct') return `${sign}${(d * 100).toFixed(1)} pp`;
  return `${sign}${d.toFixed(2)}`;
}

// ---------------------------------------------------------------------------
// Text

function table(rows: string[][]): string[] {
  const widths = rows[0].map((_, c) => Math.max(...rows.map((r) => r[c].length)));
  return rows.map((r) => r.map((cell, c) => (c === 0 ? cell.padEnd(widths[c]) : cell.padStart(widths[c]))).join('  ').trimEnd());
}

function adaptiveText({ window, grading: g, bands }: AdaptiveRule, calibration: number): string {
  const grades = `clean to ${g.cleanMaxWrong} wrong and no help, okay to ${g.okayMaxWrong} wrong and ${g.okayMaxHelps} help, struggled beyond or at ${g.struggledMaxLives} lives`;
  const odds = bands.map((b) => {
    const rows = b.rows.map((row) => `${row.score}: ${DIFFICULTY_ORDER.map((d) => row.weights[d]).join('/')}`);
    return `from level ${Math.max(b.from, calibration + 1)} ${rows.join(', ')}`;
  });
  return `adaptive over ${window} words (${grades}), easy/medium/hard by score ${odds.join('; ')}`;
}

function byCategoryText({ coverage, minWords, window, weak, strong }: CategoryRule): string {
  const lean = (x: number) => `${x > 0 ? '+' : ''}${x}`;
  const targets = coverage.map((t) => `${t.each} by word ${t.by}`).join(', ');
  return `; by category from ${minWords} words (newest ${window}): weak <= ${weak.maxScore} score ${lean(weak.lean)} share x${weak.share}, strong >= ${strong.minScore} score ${lean(strong.lean)} share x${strong.share}; each category ${targets}`;
}

function adventureLine(a: NonNullable<Header['adventure']>): string {
  const weights = DIFFICULTY_ORDER.map((d) => `${d} ${a.calibration.weights[d]}`).join(', ');
  const later = a.adaptive
    ? adaptiveText(a.adaptive, a.calibration.levels)
    : `schedule ${a.schedule!.map((s) => `${s.tier} from level ${s.from}`).join(', ')}`;
  const c = a.categories;
  const categories = c ? `; categories ${CATEGORIES.map((id) => `${id} ${c[id]}`).join(', ')}` : '';
  return `Adventure: plays ${a.rules} rules; levels 1-${a.calibration.levels} draw by weight (${weights}), then ${later}; keeps ${a.keep} word records${categories}${a.byCategory ? byCategoryText(a.byCategory) : ''}`;
}

function headerLines(h: Header, opts: { sides?: boolean } = {}): string[] {
  const out = [
    h.banner,
    BANNER_NOTE,
    '',
    `Player model: ${h.player.name}`,
    ...h.player.lines.map((l) => `  ${l}`),
    `Power-up policy: ${h.policy.name}`,
    ...h.policy.triggers.map((l) => `  ${l}`),
    `Theme: ${h.theme}   Difficulty: ${h.difficulty}`,
    ...(h.adventure && !opts.sides ? [adventureLine(h.adventure)] : []),
    ...(h.classic ? [`Classic: plays ${h.classic.rules} rules; schedule ${h.classic.schedule.map((s) => `${s.tier} from level ${s.from}`).join(', ')}`] : []),
    `Pool: ${h.pool.size} words (${h.pool.drafts} draft; drafts ${h.pool.includeDrafts ? 'included' : 'excluded'})`,
    `Bags: ${h.bags}   Word cap: ${h.cap} (${h.capSource})   Runs: ${h.runs}   Seed: ${h.seed}`,
    `Git: ${h.gitSha}`,
  ];
  if (!opts.sides) {
    out.push(`Config: ${h.config}`, `Config changes: ${h.configChanges.length ? h.configChanges.join(', ') : 'none'}`);
    for (const f of h.flags) out.push(`FLAG: ${f}`);
  }
  return out;
}

function clubTable(s: Summary): string[] {
  const head = ['club', 'crore', 'hits', 'at risk', 'reached', 'reach %', 'lost', 'censored', 'survival', 'boss att/win/loss', 'misses', 'undos', 'lives@boss', 'stock@boss R/E/U/X'];
  const rows = [head];
  for (const c of s.clubs) {
    rows.push([
      String(c.index + 1),
      String(c.crore),
      String(c.hits),
      String(c.atRisk),
      String(c.reached),
      fmt(c.reachedPct, 'pct'),
      String(c.lost),
      String(c.censored),
      fmt(c.survival, 'pct'),
      `${c.bossAttempts}/${c.bossWins}/${c.bossLosses}`,
      String(c.misses),
      String(c.undos),
      fmt(c.livesAtBoss, 'num'),
      c.stockAtBoss.map((v) => fmt(v, 'num')).join('/'),
    ]);
  }
  return table(rows);
}

export function renderText(s: Summary): string {
  const lines = headerLines(s.header);
  lines.push('', 'Outcomes (lost and capped are different things; capped runs are censored, not losses)');
  lines.push(`  lost: ${s.outcomes.lost}   capped: ${s.outcomes.capped}   of ${s.header.runs} runs`);
  lines.push(`  hits p10/p50/p90: ${fmt(s.hits.p10, 'int')}/${fmt(s.hits.p50, 'int')}/${fmt(s.hits.p90, 'int')}`);
  lines.push(`  words at loss p10/p50/p90: ${fmt(s.wordsAtLoss.p10, 'int')}/${fmt(s.wordsAtLoss.p50, 'int')}/${fmt(s.wordsAtLoss.p90, 'int')}`);
  lines.push('', 'Clubs (row N is the stretch that ends in club N; survival = reached / (reached + lost), capped runs excluded)');
  lines.push(...clubTable(s).map((l) => `  ${l}`));
  lines.push('', 'Where runs end (the level a run was lost on; share of all runs, capped runs in no band)');
  lines.push(...table([['levels', 'lost', 'share'], ...s.endings.map((e) => [e.band, String(e.lost), fmt(e.share, 'pct')])]).map((l) => `  ${l}`));
  const h = s.healing;
  lines.push('', 'Healing per run');
  lines.push(`  won back by solves: ${fmt(h.refundPerRun, 'num')}   wasted at full lives: ${fmt(h.wastedPerRun, 'num')} (${fmt(h.wastedShare, 'pct')})`);
  lines.push(`  boss wins: ${fmt(h.bossWinsPerRun, 'num')}   lives they restored: ${fmt(h.refilledPerRun, 'num')}`);
  lines.push('', 'Power-ups per run');
  lines.push(...table([['slot', 'earned', 'used'], ...SLOT_NAMES.map((n, i) => [n, fmt(s.powerUps.earnedPerRun[i], 'num'), fmt(s.powerUps.usedPerRun[i], 'num')])]).map((l) => `  ${l}`));
  lines.push('', `Repeats per run: mean ${fmt(s.repeats.mean, 'num')}, max ${s.repeats.max}`);
  lines.push(`Words also drawn in the previous run: ${fmt(s.seenInPreviousRun, 'pct')}`);
  lines.push(
    `Remove: ${s.remove.uses} uses, asked for ${s.remove.asked}, average letters removed ${fmt(s.remove.avgRemoved, 'num')}, fewer than asked ${fmt(s.remove.shareShort, 'pct')}`,
  );
  lines.push(`Boss draws: ${s.boss.draws}, from a bag no bigger than bossCandidates (${s.boss.candidates}): ${fmt(s.boss.shareSmallBag, 'pct')}`);
  if (s.classic) lines.push(...classicLines(s.classic));
  if (s.adventure) lines.push(...adventureLines(s.adventure));
  return `${lines.join('\n')}\n`;
}

function bandTable(bands: readonly BandRow[]): string[] {
  const rows = [['levels', 'draws', 'easy', 'medium', 'hard'], ...bands.map((b) => [b.band, String(b.draws), ...DIFFICULTY_ORDER.map((d) => fmt(b.shares[d], 'pct'))])];
  return table(rows).map((l) => `  ${l}`);
}

function adventureLines(a: AdventureSummary): string[] {
  const b = a.backToBack;
  return [
    '',
    'Adventure tier mix by level band (share of the words drawn at those levels)',
    ...table([
      ['levels', 'draws', ...DIFFICULTY_ORDER, 'score'],
      ...a.bands.map((x) => [x.band, String(x.draws), ...DIFFICULTY_ORDER.map((d) => fmt(x.shares[d], 'pct')), fmt(x.score ?? null, 'num')]),
    ]).map((l) => `  ${l}`),
    'Adventure category mix (share of the words drawn at those levels)',
    ...table([['levels', 'draws', ...CATEGORIES], ...a.categoryMix.map((r) => [r.band, String(r.draws), ...CATEGORIES.map((c) => fmt(r.shares[c], 'pct'))])]).map((l) => `  ${l}`),
    `Back-to-back category draws: ${b.draws} of ${b.of} words (${fmt(b.share, 'pct')}), in ${b.runs} runs`,
    `Categories per run: mean ${fmt(a.categoriesPerRun.mean, 'num')}, median ${fmt(a.categoriesPerRun.median, 'int')}`,
    ...a.coverage.map((c) => `Every category ${c.each}+ times in the first ${c.by} words: ${fmt(c.share, 'pct')} of the ${c.runs} runs that got there`),
  ];
}

function classicLines(c: ClassicSummary): string[] {
  const o = c.offSchedule;
  return [
    '',
    'Classic tier mix by level band (share of the words drawn at those levels)',
    ...bandTable(c.bands),
    `Levels ${c.bands[0].band} off the schedule: ${o.draws} of ${o.of} draws (${fmt(o.share, 'pct')}), in ${o.runs} runs`,
  ];
}

// ---------------------------------------------------------------------------
// Comparison

export interface DeltaRow {
  key: string;
  label: string;
  kind: Kind;
  a: number | null;
  b: number | null;
  delta: number | null;
}

export interface Comparison {
  a: Summary;
  b: Summary;
  /** Clubs are matched by ladder position; each side's crore and hits are in the club rows. */
  deltas: DeltaRow[];
}

export function compare(a: Summary, b: Summary): Comparison {
  const mb = new Map(metrics(b).map((m) => [m.key, m]));
  const ma = new Map(metrics(a).map((m) => [m.key, m]));
  const keys = [...new Set([...ma.keys(), ...mb.keys()])];
  const deltas = keys.map((key): DeltaRow => {
    const x = ma.get(key);
    const y = mb.get(key);
    const va = x ? x.value : null;
    const vb = y ? y.value : null;
    return { key, label: (x ?? y)!.label, kind: (x ?? y)!.kind, a: va, b: vb, delta: va === null || vb === null ? null : r6(vb - va) };
  });
  return { a, b, deltas };
}

export function renderCompare(c: Comparison): string {
  const lines = headerLines(c.a.header, { sides: true });
  const side = (h: Header) => [...(h.adventure ? [`  ${adventureLine(h.adventure)}`] : []), `  Config: ${h.config}`, `  Config changes: ${h.configChanges.length ? h.configChanges.join(', ') : 'none'}`, ...h.flags.map((f) => `  FLAG: ${f}`)];
  lines.push('', 'Side A (baseline)', ...side(c.a.header));
  lines.push('Side B (proposed)', ...side(c.b.header));
  lines.push('', 'Same per-run game and player seeds on both sides. Word sequences match only while both sides follow the same selection rules and paths. With carry bags each side keeps its own bag, so --bags reset keeps the pairing tighter.');
  const depth = Math.max(c.a.clubs.length, c.b.clubs.length);
  lines.push('', 'Clubs matched by ladder position');
  const pair = (s: Summary, i: number) => (s.clubs[i] ? `${s.clubs[i].crore} Cr @ ${s.clubs[i].hits} hits` : '-');
  lines.push(...table([['club', 'A', 'B'], ...Array.from({ length: depth }, (_, i) => [String(i + 1), pair(c.a, i), pair(c.b, i)])]).map((l) => `  ${l}`));
  lines.push('', 'Metrics');
  const rows = [['metric', 'A', 'B', 'delta (B - A)']];
  for (const d of c.deltas) rows.push([d.label, fmt(d.a, d.kind), fmt(d.b, d.kind), fmtDelta(d.a, d.b, d.kind)]);
  lines.push(...table(rows).map((l) => `  ${l}`));
  return `${lines.join('\n')}\n`;
}

export function renderJson(value: Summary | Comparison): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}
