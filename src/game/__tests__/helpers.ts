import { seededRng } from '../rng';
import type { Content, SessionEnv } from '../runSession';
import type { CategoryId, Difficulty, RunScope, Word } from '../types';

export function word(answer: string, difficulty: Difficulty = 'easy', id = answer.toLowerCase().replace(/\W+/g, '-')): Word {
  return {
    id,
    answer,
    difficulty,
    chips: ['1998', 'Romance'],
    clue: 'A clue',
    extraClue: 'An extra clue',
    status: 'draft',
    category: 'filmy',
  };
}

// ---- saved-run fixtures (runSession, runStore) ----

const BANK: [string, string, Difficulty][] = [
  ['don', 'DON', 'easy'],
  ['roja', 'ROJA', 'easy'],
  ['sholay', 'SHOLAY', 'easy'],
  ['dilwale', 'DILWALE', 'easy'],
  ['anari', 'ANARI', 'easy'],
  ['bhoot', 'BHOOT', 'easy'],
  ['koi-mil-gaya', 'KOI MIL GAYA', 'easy'],
  ['don-2', 'DON 2', 'easy'],
  ['raaz', 'RAAZ', 'easy'],
  ['golmaal', 'GOLMAAL', 'easy'],
  ['jab-we-met', 'JAB WE MET', 'medium'],
  ['pk', 'PK', 'medium'],
  ['lagaan', 'LAGAAN', 'hard'],
  ['devdas', 'DEVDAS', 'hard'],
];

export const BANK_WORDS: Word[] = BANK.map(([id, answer, difficulty]) => word(answer, difficulty, id));

/** A fixed word bank. `words` can be swapped to simulate word bank edits. */
export function bankContent(words: Word[] = BANK_WORDS): Content {
  return {
    pool: (_theme: RunScope, _d: Difficulty, tiers) => words.filter((w) => tiers.includes(w.difficulty)),
    byId: (id) => words.find((w) => w.id === id),
  };
}

export function testEnv(seed = 1, words: Word[] = BANK_WORDS): SessionEnv {
  let n = 0;
  return { rng: seededRng(seed), content: bankContent(words), newRunId: () => `run-${(n += 1)}` };
}

// ---- a mixed word bank for Adventure ----

export const CATEGORY_IDS: readonly CategoryId[] = ['filmy', 'khana', 'safar', 'cricket', 'tyohar'];
const PER_TIER: Record<Difficulty, number> = { easy: 3, medium: 2, hard: 2 };

/** Every category with 3 easy, 2 medium and 2 hard words: `<category>-<tier>-<n>`, answered "<CATEGORY> <TIER> <N>" in letters. */
export function mixedBank(categories: readonly CategoryId[] = CATEGORY_IDS): Word[] {
  return categories.flatMap((category) =>
    (Object.keys(PER_TIER) as Difficulty[]).flatMap((tier) =>
      Array.from({ length: PER_TIER[tier] }, (_, n) => ({
        ...word(`${category} ${tier} ${'ABCDEFG'[n]}`.toUpperCase(), tier, `${category}-${tier}-${n}`),
        category,
      })),
    ),
  );
}

/** 5 categories, 35 words. */
export const MIXED_WORDS: Word[] = mixedBank();
/** Two categories only, 14 words: after one word, the previous category is often the only one left. */
export const TWO_CATEGORY_WORDS: Word[] = mixedBank(['filmy', 'khana']);

/** Like `bankContent`, but a category scope sees only its own words and `adventure` sees all of them. */
export function scopedContent(words: Word[]): Content {
  return {
    pool: (scope: RunScope, _d: Difficulty, tiers) => words.filter((w) => (scope === 'adventure' || w.category === scope) && tiers.includes(w.difficulty)),
    byId: (id) => words.find((w) => w.id === id),
  };
}

export function mixedEnv(seed = 1, words: Word[] = MIXED_WORDS): SessionEnv {
  let n = 0;
  return { rng: seededRng(seed), content: scopedContent(words), newRunId: () => `run-${(n += 1)}` };
}
