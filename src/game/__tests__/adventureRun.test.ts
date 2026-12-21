import { poolFor, wordById } from '@/data/words';

import { lettersOf } from '../answer';
import { DIFFICULTY_ORDER } from '../config';
import { reduce, startDoc, type SessionEnv } from '../runSession';
import { ladderOf, type SlotDoc } from '../runSnapshot';
import { seededRng } from '../rng';
import { emptyBag } from '../shuffleBag';

/**
 * One Adventure run on the real word bank and the real ladder (no test ladder), by a perfect solver.
 * These pin what a player gets: the golden draws lock the draw for the adaptive engine (#31) to keep.
 */
const BANK = poolFor('adventure', 'medium', DIFFICULTY_ORDER);

function envFor(seed: number): SessionEnv {
  return { rng: seededRng(seed), content: { pool: poolFor, byId: wordById }, newRunId: () => 'run' };
}

function playBank(seed: number) {
  const env = envFor(seed);
  let doc = startDoc('adventure', 'adventure', { bag: emptyBag(), best: null }, env) as SlotDoc;
  const steps: { id: string; category: string; tier: string; boss: boolean; unused: string[] }[] = [];
  steps.push({ ...stepOf(doc), unused: [doc.run.current!.word.id, ...doc.bag.remaining] });
  for (let level = 1; level < BANK.length; level += 1) {
    for (const letter of lettersOf(doc.run.current!.word.answer)) {
      const r = reduce(doc, { type: 'guess', letter }, env);
      if (r.kind === 'changed') doc = r.doc;
    }
    const before = doc.bag.remaining;
    const r = reduce(doc, { type: 'continue' }, env);
    if (r.kind !== 'changed') throw new Error(`level ${level}: continue was ${r.kind}`);
    doc = r.doc;
    steps.push({ ...stepOf(doc), unused: before });
  }
  return { doc, steps };
}

function stepOf(doc: SlotDoc) {
  const w = doc.run.current!.word;
  return { id: w.id, category: w.category, tier: w.difficulty, boss: doc.run.current!.isBoss };
}

describe('an Adventure run through the whole word bank', () => {
  const { doc, steps } = playBank(7);
  const categoryOf = new Map(BANK.map((w) => [w.id, w.category]));

  it('plays every word of every category once, and none twice', () => {
    expect(BANK.length).toBeGreaterThan(100);
    expect(new Set(steps.map((s) => s.id))).toEqual(new Set(BANK.map((w) => w.id)));
    expect(steps).toHaveLength(BANK.length);
  });

  it('never draws a category twice in a row while another category has an unused word', () => {
    steps.slice(1).forEach((step, i) => {
      const prev = steps[i].category;
      if (step.unused.some((id) => categoryOf.get(id) !== prev)) expect(`level ${i + 2} ${step.category}`).not.toBe(`level ${i + 2} ${prev}`);
    });
    // The bank is wide enough that this only gives way at the very end.
    expect(steps.filter((s, i) => i && s.category === steps[i - 1].category).length).toBeLessThan(5);
  });

  it('draws nothing hard in levels 1-5', () => {
    expect(steps.slice(0, 5).map((s) => s.tier)).not.toContain('hard');
  });

  it('puts boss rounds at the ladder: levels 10, 20 and 35 first', () => {
    const ladder = ladderOf(doc.rules);
    steps.forEach((s, i) => expect(s.boss).toBe(ladder.isBossWord(i)));
    expect(steps.flatMap((s, i) => (s.boss ? [i + 1] : [])).slice(0, 3)).toEqual([10, 20, 35]);
  });

  it('draws the first 12 words of seed 7 as it did when the run was built (golden)', () => {
    expect(steps.slice(0, 12).map((s) => s.id)).toEqual(GOLDEN_SEED_7);
  });
});

// Captured once the draw was final (calibration 1:1 easy:medium by tier, Classic's schedule after, the category rule).
// They also depend on the word bank: adding, removing or re-tiering a playable word changes them, and then the
// new ids are the ones to paste here (the other tests in this file still have to pass as they are).
const GOLDEN_SEED_7 = [
  'tyohar-018',
  'cricket-023',
  'tyohar-006',
  'cricket-014',
  'tyohar-023',
  'filmy-023',
  'cricket-017',
  'safar-022',
  'filmy-018',
  'khana-027',
  'tyohar-021',
  'khana-016',
];
