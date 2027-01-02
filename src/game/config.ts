/**
 * Game tuning lives here so it can change without touching logic or screens.
 * Values come from BRIEF.md section 3.
 */
import type { AdaptiveRule, CategoryRule } from './adventure';
import type { CategoryId, Difficulty, DifficultyRules, TierStep } from './types';

/** The lives sign shows this many marks unless the run has `RUN_LIVES_MARKS` lives; pre-locked ones are drawn faint. */
export const LIVES_MARKS = 9;

/** A run of this many lives (Classic and Adventure) shows this many marks, none locked. Challenges keep `LIVES_MARKS`. */
export const RUN_LIVES_MARKS = 7;

/** Lives won back on moving on from a solved word that isn't a boss (a boss win refills them all). */
export const LIVES_BACK_ON_SOLVE = 2;

export const DIFFICULTY_ORDER: Difficulty[] = ['easy', 'medium', 'hard'];

export const DIFFICULTY_RULES: Record<Difficulty, DifficultyRules> = {
  easy: {
    lives: 9,
    locked: 0,
    showChips: true,
    shownClues: ['clue'],
    hiddenClues: ['extraClue'],
    pool: ['easy'],
  },
  medium: {
    lives: 7,
    locked: 2,
    showChips: false,
    shownClues: ['clue'],
    hiddenClues: ['extraClue'],
    pool: ['easy', 'medium'],
  },
  hard: {
    lives: 5,
    locked: 4,
    showChips: false,
    shownClues: [],
    hiddenClues: ['clue', 'extraClue'],
    pool: ['medium', 'hard'],
  },
};

/**
 * Classic: one run mode that plays `rules`' lives and clues (today Medium's), except that the word's hint
 * chips show (`showChips`), and draws each level's word from the tier its level falls in. From level `from`
 * a step's tier applies until the next step; the level is `hits + 1`. A run freezes these in its saved
 * rules, so editing this reaches new Classic runs only.
 */
export const CLASSIC_RULES: { rules: Difficulty; showChips: boolean; schedule: readonly TierStep[] } = {
  rules: 'medium',
  showChips: true,
  schedule: [
    { from: 1, tier: 'easy' },
    { from: 11, tier: 'medium' },
    { from: 21, tier: 'hard' },
  ],
};

/**
 * Adventure: one run mode over every category. It plays `rules`' lives and clues (today Medium's), with the
 * hint chips shown (`showChips`). Levels 1 to `calibration.levels` pick a tier at random by
 * `calibration.weights` (easy only, so the run opens gently). `categories` says how often each category is
 * drawn, relative to the others (the familiar ones more often; a starting value to tune after playing). It is
 * a weight per draw, so the no-repeat rule pulls the heaviest categories' real share below it. Later levels follow `schedule`,
 * Adventure's own (tuned apart from Classic's): medium from level 11, hard from 21. The schedule covers every
 * level, so lowering `calibration.levels` never leaves one uncovered. `keep` caps the per-word records a run
 * holds. A run freezes all of this in its saved rules.
 *
 * `adaptive` (#31) is the rule that takes the place of `schedule` when `enabled`; the switch is read when a run
 * starts. After the calibration, each word the run has finished is graded (see `Grading`), the newest `window`
 * grades are averaged, and the odds of each tier follow that score (easy/medium/hard).
 *
 * `byCategory` (#243) covers every category early and then steers each by its own words (see `CategoryRule`).
 * It grades words as `adaptive` does, so it applies only when both are `enabled`, and a run it applies to keeps
 * its `keep` word records instead. The coverage levels sit one short of the first two boss words.
 */
export const ADVENTURE_RULES: {
  rules: Difficulty;
  showChips: boolean;
  calibration: { levels: number; weights: Record<Difficulty, number> };
  categories: Record<CategoryId, number>;
  schedule: readonly TierStep[];
  adaptive: { enabled: boolean } & Omit<AdaptiveRule, 'kind'>;
  byCategory: { enabled: boolean; keep: number } & CategoryRule;
  keep: number;
} = {
  rules: 'medium',
  showChips: true,
  calibration: { levels: 10, weights: { easy: 1, medium: 0, hard: 0 } },
  categories: { filmy: 35, cricket: 30, khana: 15, safar: 12, tyohar: 8 },
  schedule: [
    { from: 1, tier: 'easy' },
    { from: 11, tier: 'medium' },
    { from: 21, tier: 'hard' },
  ],
  adaptive: {
    enabled: true,
    window: 5,
    grading: { points: { clean: 1, okay: 0.5, struggled: 0 }, cleanMaxWrong: 1, okayMaxWrong: 3, okayMaxHelps: 1, struggledMaxLives: 2 },
    // Rows are struggling, steady and flying. The first band starts after the calibration levels.
    bands: [
      {
        from: 1,
        rows: [
          { score: 0.2, weights: { easy: 70, medium: 30, hard: 0 } },
          { score: 0.5, weights: { easy: 30, medium: 70, hard: 0 } },
          { score: 0.85, weights: { easy: 0, medium: 80, hard: 20 } },
        ],
      },
      {
        from: 21,
        rows: [
          { score: 0.2, weights: { easy: 70, medium: 30, hard: 0 } },
          { score: 0.5, weights: { easy: 20, medium: 60, hard: 20 } },
          { score: 0.85, weights: { easy: 0, medium: 40, hard: 60 } },
        ],
      },
    ],
  },
  byCategory: {
    enabled: true,
    keep: 60,
    coverage: [
      { each: 1, by: 9 },
      { each: 2, by: 19 },
    ],
    minWords: 2,
    window: 3,
    weak: { maxScore: 0.34, lean: -0.3, share: 0.7 },
    strong: { minScore: 0.75, lean: 0.1, share: 1.15 },
  },
  keep: 20,
};

/** Power-up slots: 0 reveal a letter, 1 extra clue, 2 undo a wrong guess, 3 remove wrong letters. */
export const POWER_UP_SLOTS = 4;
export const START_POWER_UPS: readonly number[] = [2, 1, 1, 1];
/** Clearing a boss round gives this many of the slot-1 (index 0) power-up. */
export const MILESTONE_REWARD = { slot: 0, amount: 1 } as const;
/** How many wrong letters the slot-4 power-up removes. */
export const REMOVE_WRONG_COUNT = 3;

/** The club ladder. Hits are totals for the run. */
export const CLUB_LADDER: readonly { crore: number; hits: number }[] = [
  { crore: 50, hits: 10 },
  { crore: 100, hits: 20 },
  { crore: 200, hits: 35 },
  { crore: 500, hits: 55 },
  { crore: 1000, hits: 80 },
];

/**
 * How the ladder continues after its last rung: each gap in hits grows by
 * `gapGrowth`; crore amounts follow `croreSteps`, then go up by `croreEvery`.
 * With the defaults: 1500 Cr at 110, 2000 at 145, 3000 at 185, 4000 at 230...
 */
export const LADDER_EXTENSION = {
  gapGrowth: 5,
  croreSteps: [1500, 2000],
  croreEvery: 1000,
} as const;

/**
 * Test-only ladder used when EXPO_PUBLIC_TEST_LADDER=1 at build time, so a
 * milestone can be reached in a couple of words during manual or browser tests.
 */
export const TEST_CLUB_LADDER: readonly { crore: number; hits: number }[] = [
  { crore: 50, hits: 2 },
  { crore: 100, hits: 4 },
  { crore: 200, hits: 7 },
  { crore: 500, hits: 11 },
  { crore: 1000, hits: 16 },
];

/** A boss word is picked at random from this many of the longest/hardest words left in the bag. */
export const BOSS_CANDIDATES = 3;

/** Progress bars show one segment per hit, up to this many; bigger gaps are drawn proportionally. */
export const MAX_PROGRESS_SEGMENTS = 20;

/**
 * Every word is still a draft in v1. Flip this to false once the word bank is
 * reviewed so only `approved` entries are played.
 */
export const INCLUDE_DRAFT_WORDS = true;

/**
 * The fewest lives left at which each danger stage starts, the same in every theme. Full lives always look
 * calm, and any lives left below `danger` are the last life (`dangerStage` in `danger.ts`).
 */
export const DANGER_STAGES = { calm: 6, uneasy: 4, danger: 2 } as const;

/** Runs the Cricket chase scores for each letter tile that opens (`chase.ts`). Presentation only. */
export const CHASE_RUNS_PER_LETTER = 6;

/** Pause on a solved word before the next one loads (ms), unless the category is listed below. */
export const SOLVED_PAUSE_MS = 1100;

/** Categories whose win takes longer to watch (#236, #250). Pacing only. Reduce motion keeps `SOLVED_PAUSE_MS`. */
export const SOLVED_PAUSE_BY_CATEGORY: Partial<Record<CategoryId, number>> = {
  safar: 2400,
  tyohar: 2200,
  // The flame goes off and the dal is served (#250).
  khana: 2400,
};

/** The pause on a solved word of this category (ms). */
export function solvedPauseMs(category: CategoryId, reduced: boolean): number {
  return (reduced ? undefined : SOLVED_PAUSE_BY_CATEGORY[category]) ?? SOLVED_PAUSE_MS;
}

/** How long the last tile flop plays before the result screen replaces the board (ms), unless the category is listed below. */
export const FLOP_DELAY_MS = 900;

/**
 * Categories whose fall needs another hold. It changes pacing only, and is the one owner-approved exception to
 * "the same rules in every theme" (#118).
 */
export const FLOP_DELAY_BY_CATEGORY: Partial<Record<CategoryId, number>> = {
  // The rope snaps, he drops and his ghost rises (#215, #236).
  safar: 2000,
  // The bomb bangs, he flies and falls, and his ghost rises (#225, #236).
  tyohar: 2000,
  // The cooker bursts, the lid lands on the jars and his ghost rises (#249).
  khana: 2000,
  // The ball bowls him, and he lands seeing stars (#204, #239).
  cricket: 1200,
  // He falls to the crocodile, which grins (#189, #239).
  filmy: 1200,
};

/**
 * Under reduce motion nothing moves, so no category holds longer than before it was slowed. One not listed here
 * holds `FLOP_DELAY_MS`.
 */
export const FLOP_DELAY_REDUCED_BY_CATEGORY: Partial<Record<CategoryId, number>> = {
  safar: 1200,
  tyohar: 1200,
};

/** The hold for a lost word of this category (ms). */
export function flopDelayMs(category: CategoryId, reduced = false): number {
  return (reduced ? FLOP_DELAY_REDUCED_BY_CATEGORY : FLOP_DELAY_BY_CATEGORY)[category] ?? FLOP_DELAY_MS;
}
