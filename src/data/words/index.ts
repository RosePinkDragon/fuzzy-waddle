/**
 * Word bank loader. Each category has one JSON file next to this one; see the
 * README section "Adding or editing words".
 */
import { INCLUDE_DRAFT_WORDS } from '@/game/config';
import { poolDifficulties } from '@/game/difficulty';
import type { CategoryId, Difficulty, RunScope, Word, WordEntry } from '@/game/types';

import cricket from './cricket.json';
import filmy from './filmy.json';
import khana from './khana.json';
import safar from './safar.json';
import tyohar from './tyohar.json';

export const CATEGORY_IDS: CategoryId[] = ['filmy', 'khana', 'safar', 'cricket', 'tyohar'];

export const RAW_BANKS: Record<CategoryId, WordEntry[]> = {
  filmy: filmy as WordEntry[],
  khana: khana as WordEntry[],
  safar: safar as WordEntry[],
  cricket: cricket as WordEntry[],
  tyohar: tyohar as WordEntry[],
};

export const ALL_WORDS: Word[] = CATEGORY_IDS.flatMap((category) =>
  RAW_BANKS[category].map((w) => ({ ...w, category })),
);

const BY_ID = new Map(ALL_WORDS.map((w) => [w.id, w]));

export function wordById(id: string): Word | undefined {
  return BY_ID.get(id);
}

function playable(w: Word): boolean {
  return w.status === 'approved' || (INCLUDE_DRAFT_WORDS && w.status === 'draft');
}

/**
 * Words a run of this scope and difficulty draws from: one category's, or every category's for `adventure`.
 * A saved run passes the word tiers it was started with; everything else reads the live ones.
 */
export function poolFor(scope: RunScope, difficulty: Difficulty, poolTiers: readonly Difficulty[] = poolDifficulties(difficulty)): Word[] {
  const tiers = new Set(poolTiers);
  return ALL_WORDS.filter(
    (w) => (scope === 'adventure' || w.category === scope) && tiers.has(w.difficulty) && playable(w),
  );
}

/** Words available for a one-off challenge from this category. */
export function challengePool(category: CategoryId): Word[] {
  return ALL_WORDS.filter((w) => w.category === category && playable(w));
}
