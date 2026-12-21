import { answerProblem, lettersOf } from '@/game/answer';
import { ADVENTURE_RULES, CLASSIC_RULES, DIFFICULTY_ORDER, INCLUDE_DRAFT_WORDS } from '@/game/config';
import { poolDifficulties } from '@/game/difficulty';
import { layoutTiles } from '@/game/tileLayout';
import type { ThemeId } from '@/game/types';

import { ALL_WORDS, CATEGORY_IDS, RAW_BANKS, poolFor, wordById } from '..';

const playable = (w: { status: string }) => w.status === 'approved' || (INCLUDE_DRAFT_WORDS && w.status === 'draft');

const MAX_CLUE = 90;
// Longest single word that still fits at the 26px minimum on a 360px-wide phone.
const MAX_WORD_LETTERS = 11;

describe('word bank', () => {
  it('has about 30 entries per category', () => {
    for (const c of CATEGORY_IDS) expect(RAW_BANKS[c].length).toBeGreaterThanOrEqual(28);
  });

  it('has unique, opaque IDs in the category-NNN format', () => {
    const ids = ALL_WORDS.map((w) => w.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const w of ALL_WORDS) {
      expect(w.id).toMatch(new RegExp(`^${w.category}-\\d{3}$`));
      expect(wordById(w.id)).toBe(w);
    }
  });

  it.each(ALL_WORDS.map((w) => [w.id, w] as const))('%s is well formed', (_id, w) => {
    expect(answerProblem(w.answer)).toBeNull();
    expect(['easy', 'medium', 'hard']).toContain(w.difficulty);
    expect(['draft', 'approved']).toContain(w.status);
    expect(Array.isArray(w.chips)).toBe(true);
    expect(w.chips.length).toBeLessThanOrEqual(2);
    for (const chip of w.chips) expect(chip.length).toBeLessThanOrEqual(20);
    expect(w.clue.trim().length).toBeGreaterThan(5);
    expect(w.extraClue.trim().length).toBeGreaterThan(5);
    expect(w.clue.length).toBeLessThanOrEqual(MAX_CLUE);
    expect(w.extraClue.length).toBeLessThanOrEqual(MAX_CLUE);
    if (w.display !== undefined) expect(w.display.toUpperCase()).toBe(w.answer);
  });

  it.each(ALL_WORDS.map((w) => [w.id, w] as const))('%s does not give the answer away in its clues', (_id, w) => {
    const answerWords = w.answer.split(' ').filter((p) => p.replace(/[^A-Z]/g, '').length >= 4);
    for (const text of [w.clue, w.extraClue, ...w.chips]) {
      const tokens = new Set(text.toUpperCase().split(/[^A-Z0-9']+/));
      for (const a of answerWords) expect(tokens.has(a)).toBe(false);
    }
  });

  it.each(ALL_WORDS.map((w) => [w.id, w] as const))('%s fits on a phone', (_id, w) => {
    for (const part of w.answer.split(' ')) expect(part.length).toBeLessThanOrEqual(MAX_WORD_LETTERS);
    const layout = layoutTiles(w.answer, { maxWidth: 366, maxLines: 3 });
    expect(layout.fits).toBe(true);
    expect(layout.size).toBeGreaterThanOrEqual(28);
    expect(lettersOf(w.answer).size).toBeGreaterThan(0);
  });

  it('has no duplicate answers within a category', () => {
    for (const c of CATEGORY_IDS) {
      const answers = RAW_BANKS[c].map((w) => w.answer);
      expect(new Set(answers).size).toBe(answers.length);
    }
  });

  it('has no answer in more than one category', () => {
    const seen = new Map<string, string>();
    const conflicts: string[] = [];
    for (const w of ALL_WORDS) {
      const other = seen.get(w.answer);
      if (other !== undefined && other !== w.category) conflicts.push(`${w.answer}: ${other} and ${w.category} (${w.id})`);
      seen.set(w.answer, w.category);
    }
    expect(conflicts).toEqual([]);
  });

  it('gives every theme and difficulty a decent pool', () => {
    const themes: ThemeId[] = [...CATEGORY_IDS];
    for (const t of themes) {
      for (const d of DIFFICULTY_ORDER) expect(poolFor(t, d).length).toBeGreaterThanOrEqual(12);
    }
  });

  it('gives every category a playable word in every tier Classic schedules, and enough easy words for its first step', () => {
    for (const t of CATEGORY_IDS) {
      const pool = poolFor(t, CLASSIC_RULES.rules, DIFFICULTY_ORDER);
      for (const step of CLASSIC_RULES.schedule) {
        expect(`${t} ${step.tier}:${pool.filter((w) => w.difficulty === step.tier).length > 0}`).toBe(`${t} ${step.tier}:true`);
      }
      const [first, second] = CLASSIC_RULES.schedule;
      expect(pool.filter((w) => w.difficulty === first.tier).length).toBeGreaterThanOrEqual(second.from - first.from);
    }
  });

  it('gives the adventure scope every category, and leaves each category pool as the direct filter has it', () => {
    for (const d of DIFFICULTY_ORDER) {
      const all = poolFor('adventure', d);
      expect(new Set(all.map((w) => w.category))).toEqual(new Set(CATEGORY_IDS));
      expect(all.map((w) => w.id).sort()).toEqual(
        CATEGORY_IDS.flatMap((c) => poolFor(c, d)).map((w) => w.id).sort(),
      );
      for (const c of CATEGORY_IDS) {
        const direct = ALL_WORDS.filter((w) => w.category === c && poolDifficulties(d).includes(w.difficulty) && playable(w));
        expect(poolFor(c, d).map((w) => w.id)).toEqual(direct.map((w) => w.id));
      }
    }
  });

  it('gives every tier Adventure calibrates or schedules words in at least two categories, so the category rule can always move on', () => {
    const { calibration, schedule } = ADVENTURE_RULES;
    const tiers = new Set([...DIFFICULTY_ORDER.filter((d) => calibration.weights[d] > 0), ...schedule.map((s) => s.tier)]);
    expect([...tiers].length).toBeGreaterThan(0);
    const pool = poolFor('adventure', ADVENTURE_RULES.rules, DIFFICULTY_ORDER);
    for (const tier of tiers) {
      const categories = new Set(pool.filter((w) => w.difficulty === tier).map((w) => w.category));
      expect(`${tier}:${categories.size >= 2}`).toBe(`${tier}:true`);
    }
  });

  it('honours the tiers a saved run was started with, for the adventure scope too', () => {
    expect(new Set(poolFor('adventure', 'medium', ['hard']).map((w) => w.difficulty))).toEqual(new Set(['hard']));
  });

  it('draws each theme only from its own category', () => {
    for (const t of CATEGORY_IDS) {
      const cats = new Set(poolFor(t, 'easy').map((w) => w.category));
      expect([...cats]).toEqual([t]);
    }
  });
});
