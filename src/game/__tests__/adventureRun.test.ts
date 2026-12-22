import { poolFor, wordById } from '@/data/words';

import { tierWeights, type AdventureDraw } from '../adventure';
import { lettersOf } from '../answer';
import { DIFFICULTY_ORDER } from '../config';
import { beginWord, startRun } from '../run';
import { reduce, startDoc, type SessionEnv } from '../runSession';
import { adventureRules, ladderOf, parseDoc, serializeDoc, type SlotDoc } from '../runSnapshot';
import { seededRng } from '../rng';
import { drawAdventure, emptyBag } from '../shuffleBag';

/**
 * One Adventure run on the real word bank and the real ladder (no test ladder), by a perfect solver.
 * These pin what a player gets: the golden draws lock the draw for the adaptive engine (#31) to keep.
 */
const BANK = poolFor('adventure', 'medium', DIFFICULTY_ORDER);

function envFor(seed: number): SessionEnv {
  return { rng: seededRng(seed), content: { pool: poolFor, byId: wordById }, newRunId: () => 'run' };
}

const startLive = (env: SessionEnv) => startDoc('adventure', 'adventure', { bag: emptyBag(), best: null }, env) as SlotDoc;

/** A run as one saved before #184 holds it: easy or medium at 1:1 in levels 1-5, and no category weights. */
function startOld(env: SessionEnv): SlotDoc {
  const rules = adventureRules();
  const { categories: _, ...rest } = rules.draw as AdventureDraw;
  const draw: AdventureDraw = { ...rest, calibration: { levels: 5, weights: { easy: 1, medium: 1, hard: 0 } } };
  const first = drawAdventure(emptyBag(), BANK, env.rng, { boss: false, weights: tierWeights(draw, 1, []) });
  const run = startRun('adventure', 'medium', rules.config.startPowerUps);
  const doc = { ...startLive(envFor(0)), rules: { ...rules, draw }, run: beginWord(run, BANK.find((w) => w.id === first.id)!, false), bag: first.bag };
  const saved = parseDoc(serializeDoc(doc), 'adventure', 'adventure');
  if (!saved.ok) throw new Error(saved.detail);
  return saved.doc;
}

function playBank(seed: number, start: (env: SessionEnv) => SlotDoc = startLive) {
  const env = envFor(seed);
  let doc = start(env);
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
    // The bank is wide enough that this only gives way once most of it is used.
    expect(steps.slice(0, 100).filter((s, i) => i && s.category === steps[i - 1].category)).toEqual([]);
  });

  it('draws only easy words in levels 1-5, whatever the seed', () => {
    for (let s = 1; s <= 100; s += 1) {
      const env = envFor(s);
      let run = startLive(env);
      for (let level = 1; level <= 5; level += 1) {
        expect(`seed ${s} level ${level}: ${run.run.current!.word.difficulty}`).toBe(`seed ${s} level ${level}: easy`);
        for (const letter of lettersOf(run.run.current!.word.answer)) {
          const r = reduce(run, { type: 'guess', letter }, env);
          if (r.kind === 'changed') run = r.doc;
        }
        const r = reduce(run, { type: 'continue' }, env);
        if (r.kind === 'changed') run = r.doc;
      }
    }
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

describe('an Adventure run saved before #184', () => {
  const { steps } = playBank(7, startOld);

  it('keeps its old draw: the same words from the same random numbers (golden)', () => {
    expect(steps.slice(0, 12).map((s) => s.id)).toEqual(GOLDEN_SEED_7_BEFORE_184);
    expect(steps.filter((s, i) => i && s.category === steps[i - 1].category).length).toBeLessThan(5);
  });
});

// Captured once each draw was final. They also depend on the word bank: adding, removing or re-tiering a playable
// word changes them, and then the new ids are the ones to paste here (the other tests in this file still have to
// pass as they are).
// Before #184: calibration 1:1 easy:medium by tier, Classic's schedule after, the category rule.
const GOLDEN_SEED_7_BEFORE_184 = [
  'tyohar-022',
  'filmy-024',
  'safar-014',
  'khana-023',
  'filmy-058',
  'khana-049',
  'tyohar-017',
  'filmy-017',
  'cricket-023',
  'filmy-056',
  'tyohar-021',
  'filmy-053',
];

// The live rule: easy only in levels 1-5, categories by weight.
const GOLDEN_SEED_7 = [
  'khana-004',
  'tyohar-013',
  'khana-008',
  'cricket-010',
  'filmy-046',
  'tyohar-022',
  'filmy-024',
  'safar-019',
  'cricket-023',
  'filmy-069',
  'cricket-020',
  'safar-016',
];
