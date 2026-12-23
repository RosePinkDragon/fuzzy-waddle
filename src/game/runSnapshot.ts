/**
 * The saved form of one run: the document kept for each theme + mode (a difficulty, or Classic).
 * One JSON document holds everything that has to agree (the rules the run
 * started under, the complete run, the matching shuffle bag, the best score
 * and the terminal outcome), so a single completed write is a transition.
 *
 * Pure TypeScript: it validates untrusted JSON and never touches storage.
 * `runSession.ts` changes documents; `lib/runStore.ts` reads and writes them.
 */
import { ADVENTURE_RULES, CLASSIC_RULES, DIFFICULTY_ORDER, DIFFICULTY_RULES, POWER_UP_SLOTS } from './config';
import type { AdaptiveRule, AdventureDraw, Assessment, CategoryRule, Nudge, OddsRow, TierWeights, WordRecord } from './adventure';
import { ALPHABET, answerProblem, isSolved, lettersOf } from './answer';
import { defaultGameConfig, mergeGameConfig, validateGameConfig, type GameConfig } from './gameConfig';
import type { ClueSettings } from './difficulty';
import { Ladder, activeLadder, type Rung } from './milestones';
import { levelOf, livesLeft, type RunState, type WordPlay } from './run';
import { upgradeDoc } from './runMigration';
import type { BagState } from './shuffleBag';
import type { CategoryId, ClueLevel, Difficulty, RunMode, RunScope, ThemeId, TierStep, Word } from './types';

/**
 * Bump when the document layout changes, and add a step to `runMigration.ts`. A version with no step
 * recovers visibly instead of loading. 2 added `mode`.
 */
export const SCHEMA_VERSION = 2;
/**
 * Bump when the meaning of the saved rules (how actions use them) changes. 2 added `rules.draw`,
 * 3 added `rules.config.livesBackOnSolve`, 4 added Adventure's `adaptive` later rule.
 */
export const RULES_VERSION = 4;

const MAX_COUNT = 1_000_000;
/** The most word records an Adventure run may keep (about 150 bytes each). */
const MAX_KEEP = 100;
/** The categories, in the order home shows them (the same order as `THEME_ORDER`). */
export const CATEGORIES: readonly CategoryId[] = ['filmy', 'khana', 'safar', 'cricket', 'tyohar'];
const THEMES: readonly ThemeId[] = CATEGORIES;

/**
 * How a run picks its next word. `bag`: the next word of the shuffle bag (the old difficulties).
 * `schedule`: each level draws from the tier its step names (Classic); see `tierForLevel`.
 * `adventure`: calibration, then a schedule or the adaptive rule, and no word from the previous category; see `AdventureDraw`.
 */
export type DrawRule = { kind: 'bag' } | { kind: 'schedule'; steps: TierStep[] } | AdventureDraw;

/** The rules a run was started under. Actions on a saved run read these, never the live config. */
export interface SavedRules {
  config: GameConfig;
  clues: ClueSettings;
  /** Word tiers the run draws from. */
  pool: Difficulty[];
  draw: DrawRule;
}

/** A positive best only; a zero-only best is stored as `null` ("not played yet"). */
export interface BestScore {
  hits: number;
  club: number | null;
}

export type TerminalReason = 'lost' | 'abandoned';

export interface TerminalInfo {
  reason: TerminalReason;
  /** Hits when the run ended; already settled into `best` when positive. */
  hits: number;
  club: number | null;
}

/** Statuses a saved run can be in. `ready` is internal to a draw and is never saved. */
export type SavedStatus = 'playing' | 'solved' | 'milestone' | 'over';

export interface SlotDoc {
  schema: typeof SCHEMA_VERSION;
  rulesVersion: typeof RULES_VERSION;
  theme: RunScope;
  /** The slot this run is saved in. For the difficulties it equals `difficulty`; Classic and Adventure play another tier's rules. */
  mode: RunMode;
  /** The rules tier the engine reads lives and clues from. */
  difficulty: Difficulty;
  /** Identity of this run. A New run gets a new one. */
  runId: string;
  /** Counts completed transitions of this run; stale writers are rejected by it. */
  revision: number;
  rules: SavedRules;
  run: RunState;
  bag: BagState;
  best: BestScore | null;
  /** The best when this run began, so "new best" can be shown after the best is settled. */
  bestAtStart: BestScore | null;
  terminal: TerminalInfo | null;
  /** What an Adventure run knows about its finished words. Present on Adventure documents only. */
  assessment?: Assessment;
}

// ---------- slots ----------

/** True for a difficulty: the modes that have their own rules tier and legacy `bag:`/`best:` keys. */
export function isDifficulty(mode: RunMode): mode is Difficulty {
  return DIFFICULTY_ORDER.includes(mode as Difficulty);
}

/**
 * True when a saved slot exists for this pair: a category with a difficulty or `classic`, or `adventure`
 * with `adventure`. Anything else (`adventure` with a difficulty, a category with `adventure`) is no slot.
 */
export function isSlot(scope: RunScope, mode: RunMode): boolean {
  return scope === 'adventure' ? mode === 'adventure' : mode !== 'adventure' && THEMES.includes(scope);
}

// ---------- rules ----------

/** The live rules for a difficulty, copied so later changes to `config.ts` can't reach a saved run. */
export function currentRules(difficulty: Difficulty, rungs: readonly Rung[] = activeLadder()): SavedRules {
  const d = DIFFICULTY_RULES[difficulty];
  return {
    config: mergeGameConfig(defaultGameConfig, { ladder: rungs }),
    clues: { showChips: d.showChips, shownClues: [...d.shownClues], hiddenClues: [...d.hiddenClues] },
    pool: [...d.pool],
    draw: { kind: 'bag' },
  };
}

/**
 * The live rules for a Classic run: `CLASSIC_RULES.rules`' lives and clues with its own `showChips`, every
 * word tier in the pool (the schedule picks among them), and a copy of the schedule.
 */
export function classicRules(rungs: readonly Rung[] = activeLadder()): SavedRules {
  const base = currentRules(CLASSIC_RULES.rules, rungs);
  return {
    ...base,
    clues: { ...base.clues, showChips: CLASSIC_RULES.showChips },
    pool: [...DIFFICULTY_ORDER],
    draw: { kind: 'schedule', steps: CLASSIC_RULES.schedule.map((s) => ({ ...s })) },
  };
}

/**
 * The live rules for an Adventure run: `ADVENTURE_RULES.rules`' lives and clues with its own `showChips`,
 * every word tier in the pool (the draw picks among them), and a copy of the calibration, the later rule
 * (`adaptive` picks it, else the schedule; the live switch by default) and the history size. `byCategory` adds
 * the category rule (#243; its live switch by default) and its history size; it needs `adaptive`.
 */
export function adventureRules(
  rungs: readonly Rung[] = activeLadder(),
  adaptive = ADVENTURE_RULES.adaptive.enabled,
  byCategory = ADVENTURE_RULES.byCategory.enabled,
): SavedRules {
  const steered = adaptive && byCategory;
  const base = currentRules(ADVENTURE_RULES.rules, rungs);
  return {
    ...base,
    clues: { ...base.clues, showChips: ADVENTURE_RULES.showChips },
    pool: [...DIFFICULTY_ORDER],
    draw: {
      kind: 'adventure',
      calibration: { levels: ADVENTURE_RULES.calibration.levels, weights: { ...ADVENTURE_RULES.calibration.weights } },
      after: adaptive ? adaptiveRule() : { kind: 'schedule', steps: ADVENTURE_RULES.schedule.map((s) => ({ ...s })) },
      keep: steered ? ADVENTURE_RULES.byCategory.keep : ADVENTURE_RULES.keep,
      categories: categoryWeights((c) => ADVENTURE_RULES.categories[c]),
      ...(steered ? { byCategory: categoryRule() } : {}),
    },
  };
}

/** A deep copy of the live adaptive rule, without its switch. */
function adaptiveRule(): AdaptiveRule {
  const { window, grading, bands } = ADVENTURE_RULES.adaptive;
  return JSON.parse(JSON.stringify({ kind: 'adaptive', window, grading, bands })) as AdaptiveRule;
}

/** A deep copy of the live category rule, without its switch and history size. */
function categoryRule(): CategoryRule {
  const { coverage, minWords, window, weak, strong } = ADVENTURE_RULES.byCategory;
  return JSON.parse(JSON.stringify({ coverage, minWords, window, weak, strong })) as CategoryRule;
}

/** Category weights with the keys in `CATEGORIES` order, so a document is written back byte for byte. */
function categoryWeights(weightOf: (category: CategoryId) => number): Record<CategoryId, number> {
  return Object.fromEntries(CATEGORIES.map((c) => [c, weightOf(c)])) as Record<CategoryId, number>;
}

const ladders = new WeakMap<SavedRules, Ladder>();

/** The ladder for saved rules, built once per rules object (a `Ladder` grows lazily). */
export function ladderOf(rules: SavedRules): Ladder {
  let l = ladders.get(rules);
  if (!l) {
    l = new Ladder(rules.config.ladder, rules.config.ladderExtension);
    ladders.set(rules, l);
  }
  return l;
}

// ---------- best ----------

/** The better of two bests; hits decide, and a zero or missing best never wins. */
export function betterBest(a: BestScore | null, b: BestScore | null): BestScore | null {
  if (!a) return b;
  if (!b) return a;
  return b.hits > a.hits ? b : a;
}

/**
 * The best to show beside a run's result. A best from an earlier run (or tied with this one) is shown as
 * stored, club included, so it keeps its name even if the ladder changed since. Only a run that is itself
 * the best (nothing stored, or fewer hits stored) uses its own club, which is what settlement stores.
 * A stored `club: null` means no club was reached when it was settled and is shown that way, never
 * looked up again in another ladder.
 */
export function bestToShow(best: BestScore | null, hits: number, runClub: number | null): BestScore {
  return best && best.hits >= hits ? best : { hits, club: runClub };
}

/** Folds a finished run into the best. Zero-hit endings change nothing; positive bests never drop. */
export function settleBest(best: BestScore | null, hits: number, club: number | null): BestScore | null {
  return hits > 0 ? betterBest(best, { hits, club }) : best;
}

/** Reads a stored best. Zero hits mean "not played" (null); anything malformed is `invalid`. */
export function readBest(value: unknown): { ok: true; best: BestScore | null } | { ok: false } {
  if (value === null || value === undefined) return { ok: true, best: null };
  if (!isRecord(value) || !isCount(value.hits)) return { ok: false };
  const club = value.club;
  if (club !== null && club !== undefined && !(Number.isSafeInteger(club) && (club as number) >= 0)) return { ok: false };
  if (value.hits === 0) return { ok: true, best: null };
  return { ok: true, best: { hits: value.hits, club: (club as number | null | undefined) ?? null } };
}

/** Reads a stored bag. */
export function readBag(value: unknown): BagState | null {
  if (!isRecord(value) || !Array.isArray(value.remaining)) return null;
  const { remaining, last } = value;
  if (!remaining.every((id) => typeof id === 'string' && id.length > 0) || new Set(remaining).size !== remaining.length) {
    return null;
  }
  if (last !== undefined && (typeof last !== 'string' || !last)) return null;
  return last === undefined ? { remaining: [...remaining] } : { remaining: [...remaining], last };
}

// ---------- parsing ----------

export type ParseResult =
  | { ok: true; doc: SlotDoc }
  | {
      ok: false;
      /** `unsupported`: a version this build doesn't read. `corrupt`: anything else wrong. */
      reason: 'corrupt' | 'unsupported';
      detail: string;
      /** What can be trusted from the bad document on its own: a positive best, and a valid bag. */
      salvage: { best: BestScore | null; bag: BagState | null };
    };

export function serializeDoc(doc: SlotDoc): string {
  return JSON.stringify(doc);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= MAX_COUNT;
const isStringList = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === 'string');

class Invalid extends Error {}
function need(ok: boolean, why: string): asserts ok {
  if (!ok) throw new Invalid(why);
}

function readLetters(v: unknown, name: string): string[] {
  need(Array.isArray(v), `${name}: not a list`);
  const out = v as unknown[];
  need(out.every((l) => typeof l === 'string' && ALPHABET.includes(l)), `${name}: not A-Z letters`);
  need(new Set(out).size === out.length, `${name}: repeated letters`);
  return [...(out as string[])];
}

function readClueLevels(v: unknown, name: string): ClueLevel[] {
  need(Array.isArray(v) && v.every((c) => c === 'clue' || c === 'extraClue'), `${name}: bad clue levels`);
  const out = v as ClueLevel[];
  need(new Set(out).size === out.length, `${name}: repeated clue levels`);
  return [...out];
}

/** Reads a schedule: at least one step, the first at level 1, levels strictly increasing, every tier in the pool. */
function readSteps(v: unknown, pool: readonly Difficulty[]): TierStep[] {
  need(Array.isArray(v) && v.length > 0, 'rules.draw.steps: empty');
  const steps = (v as unknown[]).map((raw): TierStep => {
    need(isRecord(raw) && Number.isSafeInteger(raw.from) && DIFFICULTY_ORDER.includes(raw.tier as Difficulty), 'rules.draw.steps: bad step');
    need(pool.includes(raw.tier as Difficulty), 'rules.draw.steps: a tier is not in the pool');
    return { from: raw.from as number, tier: raw.tier as Difficulty };
  });
  need(steps[0].from === 1, 'rules.draw.steps: the first step must start at level 1');
  need(steps.every((s, i) => i === 0 || s.from > steps[i - 1].from), 'rules.draw.steps: levels must increase');
  return steps;
}

/** Reads category weights: exactly the categories, each finite and at least 0, not all zero. */
function readCategories(v: unknown): Record<CategoryId, number> {
  need(isRecord(v), 'rules.draw.categories: not weights');
  const raw = v as Record<string, unknown>;
  need(Object.keys(raw).length === CATEGORIES.length, 'rules.draw.categories: not one weight per category');
  const weights = categoryWeights((c) => {
    const x = raw[c];
    need(typeof x === 'number' && Number.isFinite(x) && x >= 0, `rules.draw.categories.${c}: not a weight`);
    return x as number;
  });
  need(CATEGORIES.some((c) => weights[c] > 0), 'rules.draw.categories: all zero');
  return weights;
}

/** Reads tier weights that can be drawn from: each finite and at least 0, not all zero, each positive one in the pool. */
function readWeights(v: unknown, pool: readonly Difficulty[], name: string): TierWeights {
  need(isRecord(v), `${name}: missing`);
  const raw = v as Record<string, unknown>;
  const weights = {} as Record<Difficulty, number>;
  for (const tier of DIFFICULTY_ORDER) {
    const x = raw[tier];
    need(typeof x === 'number' && Number.isFinite(x) && x >= 0, `${name}.${tier}: not a weight`);
    need(x === 0 || pool.includes(tier), `${name}.${tier}: a tier that is not in the pool`);
    weights[tier] = x as number;
  }
  need(DIFFICULTY_ORDER.some((tier) => weights[tier] > 0), `${name}: all zero`);
  return weights;
}

/** A number from 0 to 1. */
function readShare(v: unknown, name: string): number {
  need(typeof v === 'number' && v >= 0 && v <= 1, `${name}: not from 0 to 1`);
  return v as number;
}

/** Reads the adaptive rule. Its window can't be longer than the history the run keeps. */
function readAdaptive(v: Record<string, unknown>, pool: readonly Difficulty[], keep: number): AdaptiveRule {
  const count = (x: unknown, name: string): number => {
    need(isCount(x), `rules.draw.after.${name}: not a count`);
    return x as number;
  };
  const window = count(v.window, 'window');
  need(window >= 1 && window <= keep, 'rules.draw.after.window: out of range');
  need(isRecord(v.grading) && isRecord(v.grading.points), 'rules.draw.after.grading: missing');
  const g = v.grading as Record<string, unknown>;
  const p = g.points as Record<string, unknown>;
  const grading = {
    points: { clean: readShare(p.clean, 'points.clean'), okay: readShare(p.okay, 'points.okay'), struggled: readShare(p.struggled, 'points.struggled') },
    cleanMaxWrong: count(g.cleanMaxWrong, 'grading.cleanMaxWrong'),
    okayMaxWrong: count(g.okayMaxWrong, 'grading.okayMaxWrong'),
    okayMaxHelps: count(g.okayMaxHelps, 'grading.okayMaxHelps'),
    struggledMaxLives: count(g.struggledMaxLives, 'grading.struggledMaxLives'),
  };
  need(grading.cleanMaxWrong <= grading.okayMaxWrong, 'rules.draw.after.grading: clean allows more wrong guesses than okay');
  need(Array.isArray(v.bands) && v.bands.length > 0, 'rules.draw.after.bands: empty');
  const bands = (v.bands as unknown[]).map((band) => {
    need(isRecord(band) && Number.isSafeInteger(band.from), 'rules.draw.after.bands: bad band');
    need(Array.isArray(band.rows) && band.rows.length > 0, 'rules.draw.after.rows: empty');
    const rows = (band.rows as unknown[]).map((row): OddsRow => {
      need(isRecord(row), 'rules.draw.after.rows: bad row');
      return { score: readShare(row.score, 'score'), weights: readWeights(row.weights, pool, 'rules.draw.after.weights') };
    });
    need(rows.every((r, i) => i === 0 || r.score > rows[i - 1].score), 'rules.draw.after.rows: scores must increase');
    return { from: band.from as number, rows };
  });
  need(bands[0].from === 1, 'rules.draw.after.bands: the first band must start at level 1');
  need(bands.every((b, i) => i === 0 || b.from > bands[i - 1].from), 'rules.draw.after.bands: levels must increase');
  return { kind: 'adaptive', window, grading, bands };
}

/**
 * Reads the category rule. Its window and coverage levels can't pass the history the run keeps, every coverage
 * target has to fit its levels, and no share may take a category's weight to 0.
 */
function readByCategory(v: unknown, keep: number): CategoryRule {
  need(isRecord(v) && Array.isArray(v.coverage) && isRecord(v.weak) && isRecord(v.strong), 'rules.draw.byCategory: missing');
  const raw = v as Record<string, unknown>;
  const whole = (x: unknown, min: number, max: number, name: string): number => {
    need(isCount(x) && x >= min && x <= max, `rules.draw.byCategory.${name}: out of range`);
    return x as number;
  };
  const nudge = (x: Record<string, unknown>, name: string): Nudge => {
    need(typeof x.lean === 'number' && x.lean >= -1 && x.lean <= 1, `rules.draw.byCategory.${name}.lean: not from -1 to 1`);
    need(typeof x.share === 'number' && x.share > 0 && x.share <= 10, `rules.draw.byCategory.${name}.share: not above 0 to 10`);
    return { lean: x.lean as number, share: x.share as number };
  };
  const window = whole(raw.window, 1, keep, 'window');
  const coverage = (raw.coverage as unknown[]).map((target) => {
    need(isRecord(target), 'rules.draw.byCategory.coverage: bad target');
    const t = target as Record<string, unknown>;
    const each = whole(t.each, 1, keep, 'coverage.each');
    return { each, by: whole(t.by, each * CATEGORIES.length, keep, 'coverage.by') };
  });
  const weak = raw.weak as Record<string, unknown>;
  const strong = raw.strong as Record<string, unknown>;
  const maxScore = readShare(weak.maxScore, 'byCategory.weak.maxScore');
  const minScore = readShare(strong.minScore, 'byCategory.strong.minScore');
  need(maxScore < minScore, 'rules.draw.byCategory: the weak and strong scores overlap');
  return {
    coverage,
    minWords: whole(raw.minWords, 1, window, 'minWords'),
    window,
    weak: { maxScore, ...nudge(weak, 'weak') },
    strong: { minScore, ...nudge(strong, 'strong') },
  };
}

/**
 * Reads an Adventure draw rule: calibration weights that can be drawn from, a schedule or the adaptive rule for
 * later levels, a history size, and category weights if the run has them (one saved before #184 doesn't).
 * The category rule, if the run has one, needs both category weights and the adaptive rule.
 */
function readAdventureDraw(draw: Record<string, unknown>, pool: readonly Difficulty[]): AdventureDraw {
  need(isRecord(draw.calibration), 'rules.draw.calibration: missing');
  const cal = draw.calibration as Record<string, unknown>;
  need(isCount(cal.levels), 'rules.draw.calibration.levels: not a count');
  const weights = readWeights(cal.weights, pool, 'rules.draw.calibration.weights');
  need(Number.isSafeInteger(draw.keep) && (draw.keep as number) >= 1 && (draw.keep as number) <= MAX_KEEP, 'rules.draw.keep: out of range');
  need(isRecord(draw.after) && (draw.after.kind === 'schedule' || draw.after.kind === 'adaptive'), 'rules.draw.after: unknown kind');
  const later = draw.after as Record<string, unknown>;
  need(draw.byCategory === undefined || (draw.categories !== undefined && later.kind === 'adaptive'), 'rules.draw.byCategory: needs categories and the adaptive rule');
  const after: AdventureDraw['after'] =
    later.kind === 'adaptive' ? readAdaptive(later, pool, draw.keep as number) : { kind: 'schedule', steps: readSteps(later.steps, pool) };
  return {
    kind: 'adventure',
    calibration: { levels: cal.levels as number, weights },
    after,
    keep: draw.keep as number,
    ...(draw.categories === undefined ? {} : { categories: readCategories(draw.categories) }),
    ...(draw.byCategory === undefined ? {} : { byCategory: readByCategory(draw.byCategory, draw.keep as number) }),
  };
}

function readRules(v: unknown): SavedRules {
  need(isRecord(v) && isRecord(v.config) && isRecord(v.clues), 'rules: missing');
  const config = v.config as Record<string, unknown>;
  for (const key of Object.keys(defaultGameConfig)) need(key in config, `rules.config.${key}: missing`);
  const checked = validateGameConfig(config);
  need(checked.ok, `rules.config: ${checked.ok ? '' : checked.errors[0]}`);
  const clues = v.clues as Record<string, unknown>;
  need(typeof clues.showChips === 'boolean', 'rules.clues.showChips: not a boolean');
  const pool = v.pool;
  need(Array.isArray(pool) && pool.length > 0 && pool.every((d) => DIFFICULTY_ORDER.includes(d as Difficulty)), 'rules.pool: bad tiers');
  need(new Set(pool as string[]).size === (pool as string[]).length, 'rules.pool: repeated tiers');
  need(isRecord(v.draw), 'rules.draw: missing');
  const draw = v.draw as Record<string, unknown>;
  need(draw.kind === 'bag' || draw.kind === 'schedule' || draw.kind === 'adventure', 'rules.draw: unknown kind');
  const drawRule: DrawRule =
    draw.kind === 'bag'
      ? { kind: 'bag' }
      : draw.kind === 'schedule'
        ? { kind: 'schedule', steps: readSteps(draw.steps, pool as Difficulty[]) }
        : readAdventureDraw(draw, pool as Difficulty[]);
  return {
    config: (checked as { ok: true; config: GameConfig }).config,
    clues: { showChips: clues.showChips as boolean, shownClues: readClueLevels(clues.shownClues, 'rules.clues.shownClues'), hiddenClues: readClueLevels(clues.hiddenClues, 'rules.clues.hiddenClues') },
    pool: [...(pool as Difficulty[])],
    draw: drawRule,
  };
}

function readWord(v: unknown): Word {
  need(isRecord(v), 'word: missing');
  const w = v as Record<string, unknown>;
  need(typeof w.id === 'string' && w.id.length > 0, 'word.id');
  need(typeof w.answer === 'string' && answerProblem(w.answer) === null, 'word.answer');
  need(DIFFICULTY_ORDER.includes(w.difficulty as Difficulty), 'word.difficulty');
  need(isStringList(w.chips), 'word.chips');
  need(typeof w.clue === 'string' && typeof w.extraClue === 'string', 'word.clue');
  need(w.status === 'draft' || w.status === 'approved', 'word.status');
  need(CATEGORIES.includes(w.category as CategoryId), 'word.category');
  need(w.display === undefined || typeof w.display === 'string', 'word.display');
  const word: Word = {
    id: w.id as string,
    answer: w.answer as string,
    difficulty: w.difficulty as Difficulty,
    chips: [...(w.chips as string[])],
    clue: w.clue as string,
    extraClue: w.extraClue as string,
    status: w.status as Word['status'],
    category: w.category as CategoryId,
  };
  if (typeof w.display === 'string') word.display = w.display;
  return word;
}

function readPlay(v: unknown, rules: SavedRules): WordPlay {
  need(isRecord(v), 'current: missing');
  const p = v as Record<string, unknown>;
  const word = readWord(p.word);
  const inAnswer = lettersOf(word.answer);
  const correct = readLetters(p.correct, 'correct');
  const wrong = readLetters(p.wrong, 'wrong');
  const undone = readLetters(p.undone, 'undone');
  const removed = readLetters(p.removed, 'removed');
  const revealed = readLetters(p.revealed, 'revealed');
  need(correct.every((l) => inAnswer.has(l)), 'correct: letter not in the answer');
  need(wrong.every((l) => !inAnswer.has(l)), 'wrong: letter in the answer');
  need(undone.every((l) => wrong.includes(l)), 'undone: not a wrong guess');
  need(removed.every((l) => !inAnswer.has(l) && !wrong.includes(l)), 'removed: letter in the answer or guessed');
  need(revealed.every((l) => correct.includes(l)), 'revealed: not a correct letter');
  need(Number.isSafeInteger(p.cluesRevealed) && (p.cluesRevealed as number) >= 0 && (p.cluesRevealed as number) <= rules.clues.hiddenClues.length, 'cluesRevealed');
  need(typeof p.isBoss === 'boolean', 'isBoss');
  return { word, correct, wrong, undone, removed, revealed, cluesRevealed: p.cluesRevealed as number, isBoss: p.isBoss as boolean };
}

function readRun(v: unknown, theme: RunScope, difficulty: Difficulty, rules: SavedRules, ladder: Ladder): RunState {
  need(isRecord(v), 'the run is missing');
  const r = v as Record<string, unknown>;
  need(r.theme === theme && r.difficulty === difficulty, 'the run is for another theme or difficulty');
  need(isCount(r.hits), 'run.hits');
  const hits = r.hits as number;
  need(isCount(r.livesLost) && (r.livesLost as number) <= rules.config.lives[difficulty], 'run.livesLost');
  need(Array.isArray(r.powerUps) && r.powerUps.length === POWER_UP_SLOTS && r.powerUps.every(isCount), 'run.powerUps');
  const status = r.status;
  // `ready` only exists between a transition and the draw that finishes it, so a saved one can't be resumed.
  need(status === 'playing' || status === 'solved' || status === 'milestone' || status === 'over', `run.status: ${String(status)} is not a savable stage`);
  const current = readPlay(r.current, rules);
  const solved = isSolved(current.word.answer, current.correct);
  const run: RunState = {
    theme,
    difficulty,
    hits,
    livesLost: r.livesLost as number,
    powerUps: [...(r.powerUps as number[])],
    current,
    status,
    lastClub: null,
  };
  if (status === 'playing') {
    need(!solved, "a solved word can't still be playing");
    need(livesLeft(run, rules.config) > 0, 'playing with no lives left');
  }
  if (status === 'solved' || status === 'milestone') {
    need(solved && hits >= 1, 'solved stage without a solved word');
    need(current.isBoss === (status === 'milestone'), 'solved stage and boss flag disagree');
  }
  if (status === 'over') need(!solved, 'over stage with a solved word');
  const bossAt = status === 'solved' || status === 'milestone' ? hits - 1 : hits;
  need(current.isBoss === ladder.isBossWord(bossAt), 'boss flag does not match the ladder');
  if (status === 'milestone') {
    const club = ladder.reached(hits);
    need(club !== null && club.hits === hits, 'milestone without a club at these hits');
    run.lastClub = club;
  } else need(r.lastClub === null || r.lastClub === undefined, 'run.lastClub');
  return run;
}

const RECORD_COUNTS = ['wrong', 'undone', 'reveals', 'clues', 'removes', 'livesLeft'] as const;

function readWordRecord(v: unknown, maxLives: number): WordRecord {
  need(isRecord(v), 'assessment: a record is not an object');
  const r = v as Record<string, unknown>;
  need(isCount(r.level) && (r.level as number) >= 1, 'assessment: record level');
  need(DIFFICULTY_ORDER.includes(r.tier as Difficulty), 'assessment: record tier');
  need(CATEGORIES.includes(r.category as CategoryId), 'assessment: record category');
  need(typeof r.boss === 'boolean', 'assessment: record boss');
  need(r.outcome === 'solved' || r.outcome === 'lost', 'assessment: record outcome');
  for (const key of RECORD_COUNTS) need(isCount(r[key]), `assessment: record ${key}`);
  need((r.undone as number) <= (r.wrong as number), 'assessment: more wrong guesses undone than made');
  need((r.livesLeft as number) <= maxLives, 'assessment: more lives left than the run has');
  need((r.outcome === 'lost') === (r.livesLeft === 0), 'assessment: outcome and lives left disagree');
  return {
    level: r.level as number,
    tier: r.tier as Difficulty,
    category: r.category as CategoryId,
    boss: r.boss,
    outcome: r.outcome,
    wrong: r.wrong as number,
    undone: r.undone as number,
    reveals: r.reveals as number,
    clues: r.clues as number,
    removes: r.removes as number,
    livesLeft: r.livesLeft as number,
  };
}

/**
 * Reads an Adventure run's history and checks it against the run it sits in. One record per finished word,
 * oldest first and capped at `keep`: its length is `min(finished, keep)` (a lost word counts as finished), its
 * levels are consecutive and end at the last finished word, `lost` is only ever the last record and exactly
 * when the run is over, and a word that has finished is the last record. A writer that counted a word twice, or
 * missed one, is corrupt here rather than quietly wrong.
 */
function readAssessment(v: unknown, rule: AdventureDraw, run: RunState, maxLives: number): Assessment {
  need(isRecord(v) && Array.isArray(v.history), 'assessment: missing');
  const history = ((v as Record<string, unknown>).history as unknown[]).map((r) => readWordRecord(r, maxLives));
  const over = run.status === 'over';
  const finished = run.hits + (over ? 1 : 0);
  need(history.length === Math.min(finished, rule.keep), 'assessment: the history does not match the finished words');
  history.forEach((r, i) => need(r.level === finished - history.length + 1 + i, 'assessment: levels are not consecutive'));
  history.forEach((r, i) => need(r.outcome !== 'lost' || (over && i === history.length - 1), 'assessment: a lost record that is not the last of a lost run'));
  if (run.status !== 'playing') {
    const last = history[history.length - 1];
    const play = run.current!;
    need(last.outcome === (over ? 'lost' : 'solved'), 'assessment: the last record does not match how the run stands');
    need(
      last.level === levelOf(run) && last.category === play.word.category && last.tier === play.word.difficulty && last.boss === play.isBoss,
      'assessment: the last record is not the current word',
    );
  }
  return { history };
}

function readSlotBest(v: unknown, name: string): BestScore | null {
  const b = readBest(v);
  need(b.ok, `${name}: malformed`);
  return b.ok ? b.best : null;
}

/** The draw rule a mode's documents carry: Adventure its own, Classic a schedule, a difficulty the bag. */
const DRAW_KIND: Record<'difficulty' | 'classic' | 'adventure', DrawRule['kind']> = { difficulty: 'bag', classic: 'schedule', adventure: 'adventure' };

function validate(o: Record<string, unknown>, theme: RunScope, mode: RunMode): SlotDoc {
  need(isSlot(theme, mode), 'not a slot');
  need(o.theme === theme, 'document is for another slot');
  need(o.mode === mode, 'mode: does not match the slot');
  // A difficulty slot plays its own rules; Classic and Adventure play the rules tier they were started with (frozen in the document).
  const family = isDifficulty(mode) ? 'difficulty' : mode;
  need(family === 'difficulty' ? o.difficulty === mode : DIFFICULTY_ORDER.includes(o.difficulty as Difficulty), 'document is for another slot');
  const difficulty = o.difficulty as Difficulty;
  need(typeof o.runId === 'string' && o.runId.length > 0 && o.runId.length <= 80, 'runId');
  need(isCount(o.revision), 'revision');
  const rules = readRules(o.rules);
  need(rules.draw.kind === DRAW_KIND[family], 'rules.draw: does not match the mode');
  const ladder = ladderOf(rules);
  const run = readRun(o.run, theme, difficulty, rules, ladder);
  const bag = readBag(o.bag);
  need(bag !== null, 'bag: malformed');
  const current = run.current!;
  need(!bag.remaining.includes(current.word.id) && bag.last === current.word.id, 'bag does not match the current word');
  const best = readSlotBest(o.best, 'best');
  const bestAtStart = readSlotBest(o.bestAtStart, 'bestAtStart');
  need((best?.hits ?? 0) >= (bestAtStart?.hits ?? 0), 'best is below the best at the start');

  let terminal: TerminalInfo | null = null;
  if (o.terminal !== null && o.terminal !== undefined) {
    need(isRecord(o.terminal), 'terminal');
    const t = o.terminal as Record<string, unknown>;
    need(t.reason === 'lost' || t.reason === 'abandoned', 'terminal.reason');
    need(t.hits === run.hits, 'terminal.hits does not match the run');
    need(t.club === null || (Number.isSafeInteger(t.club) && (t.club as number) >= 0), 'terminal.club');
    need(run.hits === 0 || (best?.hits ?? 0) >= run.hits, 'terminal result was not settled into the best');
    terminal = { reason: t.reason, hits: run.hits, club: t.club as number | null };
  }
  need((terminal?.reason === 'lost') === (run.status === 'over'), 'terminal outcome and run stage disagree');
  if (terminal?.reason === 'lost') need(livesLeft(run, rules.config) === 0, 'lost run with lives left');
  // Only an Adventure document has an assessment, and it has to have one.
  need((o.assessment !== undefined) === (family === 'adventure'), 'assessment: only an Adventure document has one');
  const assessment = rules.draw.kind === 'adventure' ? readAssessment(o.assessment, rules.draw, run, rules.config.lives[difficulty]) : undefined;

  return {
    schema: SCHEMA_VERSION,
    rulesVersion: RULES_VERSION,
    theme,
    mode,
    difficulty,
    runId: o.runId as string,
    revision: o.revision as number,
    rules,
    run,
    bag,
    best,
    bestAtStart,
    terminal,
    ...(assessment ? { assessment } : {}),
  };
}

/**
 * Validates a stored document for one slot (a theme and a mode). Never throws; a bad document says why and what is still trustworthy.
 * A document from an older build is upgraded in memory first (`runMigration.ts`); nothing is written.
 */
export function parseDoc(raw: string, theme: RunScope, mode: RunMode): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'corrupt', detail: 'not valid JSON', salvage: { best: null, bag: null } };
  }
  if (!isRecord(data)) return { ok: false, reason: 'corrupt', detail: 'not an object', salvage: { best: null, bag: null } };
  const salvage = () => {
    const a = readBest(data.best);
    const b = readBest(data.bestAtStart);
    const bag = readBag(data.bag);
    return { best: betterBest(a.ok ? a.best : null, b.ok ? b.best : null), bag };
  };
  const upgraded = upgradeDoc(data);
  if (upgraded.schema !== SCHEMA_VERSION || upgraded.rulesVersion !== RULES_VERSION) {
    return { ok: false, reason: 'unsupported', detail: `schema ${String(data.schema)} / rules ${String(data.rulesVersion)}`, salvage: salvage() };
  }
  try {
    return { ok: true, doc: validate(upgraded, theme, mode) };
  } catch (e) {
    return { ok: false, reason: 'corrupt', detail: e instanceof Invalid ? e.message : 'unreadable', salvage: salvage() };
  }
}
