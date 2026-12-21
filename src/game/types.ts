export type Difficulty = 'easy' | 'medium' | 'hard';

/**
 * The saved slot a run belongs to, beside its scope. The app creates `classic` (the level-schedule slot of
 * each category) and `adventure` (the all-category run's slot). The three difficulties are legacy slots: the
 * rules tiers (`easy`, `medium`, `hard`), challenge lives and old saves are still read, but no UI starts one.
 * `isSlot` says which scope and mode pairs exist.
 */
export type RunMode = Difficulty | 'classic' | 'adventure';

/** From level `from` onwards a schedule draws words of this tier (until the next step). */
export interface TierStep {
  from: number;
  tier: Difficulty;
}

/** A category that owns a word bank. */
export type CategoryId = 'filmy' | 'khana' | 'safar' | 'cricket' | 'tyohar';

/** A playable theme: one per category. */
export type ThemeId = CategoryId;

/**
 * Where a saved run's words come from: one category (a theme), or `adventure` for every category.
 * It is used on the saved-run path only; themes, scenes and routes stay keyed by `ThemeId`.
 */
export type RunScope = ThemeId | 'adventure';

export type WordStatus = 'draft' | 'approved';

/** One entry in a category's JSON word bank (see BRIEF.md section 6). */
export interface WordEntry {
  id: string;
  /** Uppercase, one canonical spelling. Spaces, digits and punctuation are auto-revealed. */
  answer: string;
  difficulty: Difficulty;
  /** 0 to 2 short facts, shown as chips on Easy. */
  chips: string[];
  /** One friendly Hinglish line. */
  clue: string;
  /** Shown by the slot-2 power-up. */
  extraClue: string;
  status: WordStatus;
  /** Optional: how to write the answer in sentences when title case gets it wrong (e.g. "IPL"). */
  display?: string;
}

/** A word entry tagged with the category it came from. */
export interface Word extends WordEntry {
  category: CategoryId;
}

/** A clue level that the slot-2 power-up can unlock. */
export type ClueLevel = 'clue' | 'extraClue';

export interface DifficultyRules {
  /** Lives at the start of a run and after a milestone refill. */
  lives: number;
  /** Marks on the lives sign that are pre-locked (always LIVES_MARKS - lives). */
  locked: number;
  /** Whether the chips row shows from the start. */
  showChips: boolean;
  /** Clue levels visible from the start. */
  shownClues: ClueLevel[];
  /** Clue levels the slot-2 power-up unlocks, in order. */
  hiddenClues: ClueLevel[];
  /** Word difficulties that make up the pool. */
  pool: Difficulty[];
}

export interface Club {
  /** 0-based position on the ladder. */
  index: number;
  /** Crore amount in the club's name, e.g. 100 for "100 Crore Club". */
  crore: number;
  /** Total hits needed to enter. */
  hits: number;
}

/** Returns a float in [0, 1). Injected so tests can be deterministic. */
export type Rng = () => number;
