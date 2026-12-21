import { DIFFICULTY_RULES, LIVES_MARKS, RUN_LIVES_MARKS } from './config';
import type { ClueLevel, Difficulty, DifficultyRules, TierStep } from './types';

export function rulesFor(difficulty: Difficulty): DifficultyRules {
  return DIFFICULTY_RULES[difficulty];
}

export type LifeMark = 'locked' | 'used' | 'live';

/**
 * How many marks the sign shows for a run that started with `savedLives` lives: `RUN_LIVES_MARKS` for
 * a 7-life run (Classic and Adventure), none locked, otherwise `LIVES_MARKS`. Without saved lives
 * (a challenge, which plays its word tier's lives) it is always `LIVES_MARKS`.
 */
export function signMarkCount(savedLives?: number): number {
  return savedLives === RUN_LIVES_MARKS ? RUN_LIVES_MARKS : LIVES_MARKS;
}

/**
 * The marks on the lives sign, left to right: pre-locked marks first, then lives lost, then lives left.
 * `markCount` is how many marks the sign has (the lives plus the locked marks). A saved run passes the
 * lives it started with (`SavedRules.config.lives[difficulty]`); everything else reads the live rules.
 * By default the sign has `signMarkCount(savedLives)` marks.
 */
export function lifeMarks(difficulty: Difficulty, livesLost: number, savedLives?: number, markCount = signMarkCount(savedLives)): LifeMark[] {
  const lives = savedLives ?? rulesFor(difficulty).lives;
  const locked = Math.max(0, markCount - lives);
  const used = Math.min(Math.max(livesLost, 0), lives);
  return Array.from({ length: markCount }, (_, i) => {
    if (i < locked) return 'locked';
    if (i < locked + used) return 'used';
    return 'live';
  });
}

export interface VisibleClues {
  chips: boolean;
  clue: boolean;
  extraClue: boolean;
  /** Clue levels still locked behind the slot-2 power-up. */
  locked: ClueLevel[];
}

/** The clue settings a saved run was started with (stored as `SavedRules.clues` in `runSnapshot.ts`). */
export type ClueSettings = Pick<DifficultyRules, 'showChips' | 'shownClues' | 'hiddenClues'>;

/**
 * Which clues show for a difficulty after `revealed` uses of the slot-2 power-up.
 * A saved run passes the clue settings it was started with; everything else reads the live ones.
 */
export function visibleClues(difficulty: Difficulty, revealed: number, clues: ClueSettings = rulesFor(difficulty)): VisibleClues {
  const unlocked = clues.hiddenClues.slice(0, Math.max(0, revealed));
  const shown = new Set<ClueLevel>([...clues.shownClues, ...unlocked]);
  return {
    chips: clues.showChips,
    clue: shown.has('clue'),
    extraClue: shown.has('extraClue'),
    locked: clues.hiddenClues.slice(unlocked.length),
  };
}

/** Word difficulties a run of this difficulty draws from. */
export function poolDifficulties(difficulty: Difficulty): Difficulty[] {
  return rulesFor(difficulty).pool;
}

/**
 * The word tier a schedule draws for a level: the tier of the last step that starts at or before it.
 * The level is `hits + 1` at draw time, so the first word is level 1. Pure; throws on a level below 1,
 * a fractional level, or a schedule with no step that starts at or before the level.
 */
export function tierForLevel(steps: readonly TierStep[], level: number): Difficulty {
  if (!Number.isSafeInteger(level) || level < 1) throw new Error(`Not a level: ${level}`);
  let tier: Difficulty | null = null;
  for (const step of steps) if (step.from <= level) tier = step.tier;
  if (!tier) throw new Error(`No schedule step covers level ${level}`);
  return tier;
}

/** The tiers nearest to `tier` first. A tie goes to the easier tier, which keeps hard words for hard levels. */
export function nearestTiers(tier: Difficulty): Difficulty[] {
  const order: Record<Difficulty, Difficulty[]> = {
    easy: ['easy', 'medium', 'hard'],
    medium: ['medium', 'easy', 'hard'],
    hard: ['hard', 'medium', 'easy'],
  };
  return [...order[tier]];
}
