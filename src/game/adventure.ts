/**
 * Adventure's pure helpers: the tier hook that decides which tier a level draws from, and the per-word
 * records a run keeps. Nothing here reads storage, the clock or a random source of its own. The draw
 * itself is `drawAdventure` in `shuffleBag.ts`.
 */
import { DIFFICULTY_ORDER } from './config';
import { tierForLevel } from './difficulty';
import type { GameConfig } from './gameConfig';
import { livesLeft, type RunState } from './run';
import type { CategoryId, Difficulty, Rng, TierStep } from './types';

/** How likely each tier is for a draw. Weights are relative, not probabilities, so they need not sum to 1. */
export type TierWeights = Readonly<Record<Difficulty, number>>;

/** How often each category is drawn, relative to the others. */
export type CategoryWeights = Readonly<Record<CategoryId, number>>;

/** How one finished word went, best first. */
export type Grade = 'clean' | 'okay' | 'struggled';

/** The limits that grade a word (`gradeOf`). A help is one reveal, extra clue, remove or undo. */
export interface Grading {
  /** What each grade is worth in the run score, from 0 to 1. */
  points: Readonly<Record<Grade, number>>;
  /** The most wrong guesses a clean word may have (it also takes no help). */
  cleanMaxWrong: number;
  /** More wrong guesses than this is a struggle. */
  okayMaxWrong: number;
  /** More helps than this is a struggle. */
  okayMaxHelps: number;
  /** This many lives left or fewer is a struggle. */
  struggledMaxLives: number;
}

/** The tier weights at one run score. Scores between two rows get a straight-line blend of their weights. */
export interface OddsRow {
  score: number;
  weights: TierWeights;
}

/** Every category gets at least `each` words by level `by`. */
export interface CoverageTarget {
  each: number;
  by: number;
}

/** What a category's score changes: `lean` is added to the run score for its tier odds, `share` multiplies its weight. */
export interface Nudge {
  lean: number;
  share: number;
}

/** How Adventure covers every category and steers each one by its own words (#243). */
export interface CategoryRule {
  coverage: CoverageTarget[];
  /** A category isn't nudged until this many of its words have finished. */
  minWords: number;
  /** How many of a category's newest words make its score. */
  window: number;
  /** For a score of `maxScore` or below. */
  weak: Nudge & { maxScore: number };
  /** For a score of `minScore` or above. */
  strong: Nudge & { minScore: number };
}

export interface AdaptiveRule {
  kind: 'adaptive';
  /** How many of the newest word records make the run score. */
  window: number;
  grading: Grading;
  /** Rows by level: from level `from` a band applies until the next one. Rows are in rising score order. */
  bands: { from: number; rows: OddsRow[] }[];
}

/**
 * The rule an Adventure run draws its tiers and categories by (frozen in the run's saved rules; copied from `ADVENTURE_RULES`).
 * Levels up to `calibration.levels` use `calibration.weights`; later levels follow `after`.
 * `categories` weights the category of every word; a run saved before #184 has none and draws from one combined pool.
 * `after` is a fixed `schedule`, or `adaptive` (#31), which draws by how the run has been going.
 * `byCategory` (#243) needs `categories` and the `adaptive` rule; a run saved before it, or with it switched off, has none.
 */
export interface AdventureDraw {
  kind: 'adventure';
  calibration: { levels: number; weights: TierWeights };
  after: { kind: 'schedule'; steps: TierStep[] } | AdaptiveRule;
  /** How many word records the run keeps, newest last. */
  keep: number;
  categories?: CategoryWeights;
  byCategory?: CategoryRule;
}

/** One finished word, as the adaptive engine sees it. */
export interface WordRecord {
  level: number;
  tier: Difficulty;
  category: CategoryId;
  boss: boolean;
  /** `lost` can only be a run's last record, because a lost word ends the run. */
  outcome: 'solved' | 'lost';
  /** Wrong guesses on the word, including ones an undo gave back. */
  wrong: number;
  /** Wrong guesses given back by the undo power-up. */
  undone: number;
  /** Letters revealed by the reveal power-up. */
  reveals: number;
  /** Uses of the extra-clue power-up. */
  clues: number;
  /** Uses of the remove-wrong-letters power-up. */
  removes: number;
  /** Lives left when the word finished (0 on a loss). */
  livesLeft: number;
}

/** What an Adventure run keeps about itself: its finished words, oldest first. */
export interface Assessment {
  history: WordRecord[];
}

/** A word's grade: the worst one that matches its wrong guesses, helps and lives left. */
export function gradeOf(record: WordRecord, grading: Grading): Grade {
  const helps = record.reveals + record.clues + record.removes + record.undone;
  if (record.wrong > grading.okayMaxWrong || helps > grading.okayMaxHelps || record.livesLeft <= grading.struggledMaxLives) return 'struggled';
  return record.wrong > grading.cleanMaxWrong || helps > 0 ? 'okay' : 'clean';
}

/**
 * How the run has been going, from 0 to 1: the average points of the newest `window` words, boss words
 * included. A missing word counts as okay, so one word never moves the score by more than 1 / `window`.
 */
export function runScore(history: readonly WordRecord[], rule: Pick<AdaptiveRule, 'window' | 'grading'>): number {
  const { points } = rule.grading;
  const recent = history.slice(-rule.window);
  const total = recent.reduce((sum, r) => sum + points[gradeOf(r, rule.grading)], 0);
  return (total + (rule.window - recent.length) * points.okay) / rule.window;
}

/** The weights at `score`: the first or last row beyond the ends, a straight-line blend between two rows. */
function weightsAt(rows: readonly OddsRow[], score: number): TierWeights {
  const next = rows.findIndex((row) => score <= row.score);
  if (next === 0) return { ...rows[0].weights };
  if (next < 0) return { ...rows[rows.length - 1].weights };
  const low = rows[next - 1];
  const high = rows[next];
  const t = (score - low.score) / (high.score - low.score);
  const blend = (tier: Difficulty) => low.weights[tier] + (high.weights[tier] - low.weights[tier]) * t;
  return { easy: blend('easy'), medium: blend('medium'), hard: blend('hard') };
}

/**
 * The tier weights for a level, from the run's frozen rule and this run's history only.
 * The `schedule` rule ignores the history; the `adaptive` rule reads it. Throws on a level that is
 * not a whole number from 1. `lean` is added to the run score of the `adaptive` rule (a category's nudge).
 */
export function tierWeights(rule: AdventureDraw, level: number, history: readonly WordRecord[], lean = 0): TierWeights {
  if (!Number.isSafeInteger(level) || level < 1) throw new Error(`Not a level: ${level}`);
  if (level <= rule.calibration.levels) return { ...rule.calibration.weights };
  const { after } = rule;
  if (after.kind === 'adaptive') {
    const band = after.bands.filter((b) => b.from <= level).at(-1)!;
    return weightsAt(band.rows, runScore(history, after) + lean);
  }
  const tier = tierForLevel(after.steps, level);
  return { easy: 0, medium: 0, hard: 0, [tier]: 1 };
}

/** The key `r` (from 0 to the total weight) lands on, walking `keys` in order. A weight of 0 is never landed on. */
function landOn<T>(keys: readonly T[], weightOf: (key: T) => number, r: number): T {
  let upTo = 0;
  let last = keys[0];
  for (const key of keys) {
    if (weightOf(key) <= 0) continue;
    upTo += weightOf(key);
    last = key;
    if (r < upTo) return key;
  }
  return last; // rounding at the very top of the range
}

/** The sum of the weights. Throws on a weight that is negative or not finite. */
function totalWeight<T>(keys: readonly T[], weightOf: (key: T) => number): number {
  let total = 0;
  for (const key of keys) {
    const w = weightOf(key);
    if (!Number.isFinite(w) || w < 0) throw new Error(`Bad weight for ${String(key)}: ${w}`);
    total += w;
  }
  return total;
}

/**
 * Picks a tier at random in proportion to its weight, with exactly one `rng()` call. A tier with weight 0
 * is never picked. Throws on a weight that is negative or not finite, and on weights that are all zero.
 */
export function pickTier(weights: TierWeights, rng: Rng): Difficulty {
  const weightOf = (tier: Difficulty) => weights[tier];
  const total = totalWeight(DIFFICULTY_ORDER, weightOf);
  if (!(total > 0)) throw new Error('Tier weights are all zero');
  return landOn(DIFFICULTY_ORDER, weightOf, rng() * total);
}

/**
 * Picks one of the `present` categories in proportion to its weight, with exactly one `rng()` call. One with
 * weight 0 is picked only when every present one has weight 0, and then each is equally likely. The pick
 * depends on which categories are present, not on the order they are listed in.
 */
export function pickCategory(weights: CategoryWeights, present: readonly CategoryId[], rng: Rng): CategoryId {
  if (!present.length) throw new Error('No category to pick from');
  const ids = [...present].sort();
  const total = totalWeight(ids, (id) => weights[id]);
  const weightOf = total > 0 ? (id: CategoryId) => weights[id] : () => 1;
  return landOn(ids, weightOf, rng() * (total > 0 ? total : ids.length));
}

/**
 * The record for the word that finished between two states of one run, or null when no word finished
 * (a guess that doesn't end the word, a power-up, a continue, an abandon). `prev` is the state before the
 * action and `next` the state after it. The facts come from the word's own play, so a boss win (which resets
 * lives for the next word) still records the lives it ended with. `config` is the run's frozen rules: its
 * lives say how many were left, and its `removeWrongCount` how many letters one remove power-up takes off.
 */
export function recordOf(prev: RunState, next: RunState, config: GameConfig): WordRecord | null {
  if (prev.status !== 'playing' || !prev.current) return null;
  if (next.status !== 'solved' && next.status !== 'milestone' && next.status !== 'over') return null;
  const play = next.current;
  if (!play || play.word.id !== prev.current.word.id) return null;
  const lost = next.status === 'over';
  return {
    level: prev.hits + 1,
    tier: play.word.difficulty,
    category: play.word.category,
    boss: play.isBoss,
    outcome: lost ? 'lost' : 'solved',
    wrong: play.wrong.length,
    undone: play.undone.length,
    reveals: play.revealed.length,
    clues: play.cluesRevealed,
    removes: Math.ceil(play.removed.length / config.removeWrongCount),
    livesLeft: lost ? 0 : livesLeft(prev, config),
  };
}

/** The assessment with `record` added at the end, keeping only the newest `keep`. Doesn't change its input. */
export function noteCompleted(assessment: Assessment, record: WordRecord, keep: number): Assessment {
  if (!Number.isSafeInteger(keep) || keep < 1) throw new Error(`Not a history size: ${keep}`);
  return { history: [...assessment.history, record].slice(-keep) };
}

/** The category of the last finished word, which the next draw avoids. Undefined before the first word ends. */
export function previousCategory(history: readonly WordRecord[]): CategoryId | undefined {
  return history.length ? history[history.length - 1].category : undefined;
}

/**
 * A category's score from 0 to 1: the average points of its newest `window` finished words, boss words
 * included. Null until it has `minWords` of them.
 */
export function categoryScore(
  history: readonly WordRecord[],
  category: CategoryId,
  { minWords, window }: Pick<CategoryRule, 'minWords' | 'window'>,
  grading: Grading,
): number | null {
  const recent = history.filter((r) => r.category === category).slice(-window);
  if (recent.length < minWords) return null;
  return recent.reduce((sum, r) => sum + grading.points[gradeOf(r, grading)], 0) / recent.length;
}

/** The words still owed to each category for one coverage target, and the levels left for them, this one included. */
export interface CoverageNeed {
  left: number;
  owed: Partial<Record<CategoryId, number>>;
}

/** What each target that is still open at `level` needs. A category of weight 0 is owed nothing. */
export function owedCategories(
  targets: readonly CoverageTarget[],
  level: number,
  history: readonly WordRecord[],
  categories: CategoryWeights,
): CoverageNeed[] {
  const seen = (id: CategoryId) => history.filter((r) => r.category === id).length;
  return targets
    .filter(({ by }) => by >= level)
    .map(({ each, by }) => ({
      left: by - level + 1,
      owed: Object.fromEntries(
        (Object.keys(categories) as CategoryId[]).map((id) => [id, categories[id] > 0 ? Math.max(0, each - seen(id)) : 0]),
      ),
    }));
}

/** True when, after a word of `category` now, the words still owed fit the levels left with no category twice in a row. */
export function keepsCoverage({ left, owed }: CoverageNeed, category: CategoryId): boolean {
  const mine = Math.max(0, (owed[category] ?? 0) - 1);
  const counts = Object.values({ ...owed, [category]: mine });
  const total = counts.reduce((sum, n) => sum + n, 0);
  // Its own owed words need a gap before each; another's need one between each.
  return Math.max(total, 2 * Math.max(...counts) - 1, 2 * mine) <= left - 1;
}

/** Everything the draw of the word at `level` reads from the run's rule and history (all but the boss decision). */
export interface AdventureWordOptions {
  /** The run's tier odds; `byCategory.tiers` replaces them when present. */
  weights: TierWeights;
  categories?: CategoryWeights;
  avoid?: CategoryId;
  /** Present under `byCategory` (#243): the category is then picked before the tier. */
  byCategory?: { tiers: Record<CategoryId, TierWeights>; coverage: CoverageNeed[] };
}

const NO_NUDGE: Nudge = { lean: 0, share: 1 };

/** The draw of the next word, for `drawAdventure`. Shared by the saved-run core and the simulator. */
export function adventureDrawOptions(rule: AdventureDraw, level: number, history: readonly WordRecord[]): AdventureWordOptions {
  const weights = tierWeights(rule, level, history);
  const avoid = previousCategory(history);
  const { byCategory, categories, after } = rule;
  if (!byCategory || !categories || after.kind !== 'adaptive') return { weights, categories, avoid };
  const nudge = (id: CategoryId): Nudge => {
    const score = categoryScore(history, id, byCategory, after.grading);
    if (score === null) return NO_NUDGE;
    if (score <= byCategory.weak.maxScore) return byCategory.weak;
    return score >= byCategory.strong.minScore ? byCategory.strong : NO_NUDGE;
  };
  const each = <T>(valueOf: (id: CategoryId) => T) =>
    Object.fromEntries((Object.keys(categories) as CategoryId[]).map((id) => [id, valueOf(id)])) as Record<CategoryId, T>;
  return {
    weights,
    avoid,
    categories: each((id) => categories[id] * nudge(id).share),
    byCategory: {
      tiers: each((id) => tierWeights(rule, level, history, nudge(id).lean)),
      coverage: owedCategories(byCategory.coverage, level, history, categories),
    },
  };
}
