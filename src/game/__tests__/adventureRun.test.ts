import { poolFor, wordById } from '@/data/words';

import { keepsCoverage, owedCategories, tierWeights, type AdventureDraw } from '../adventure';
import { lettersOf } from '../answer';
import { ADVENTURE_RULES, DIFFICULTY_ORDER } from '../config';
import { beginWord, startRun } from '../run';
import { reduce, startDoc, type SessionEnv } from '../runSession';
import { adventureRules, ladderOf, parseDoc, serializeDoc, type SlotDoc } from '../runSnapshot';
import { seededRng } from '../rng';
import { drawAdventure, emptyBag } from '../shuffleBag';
import type { CategoryId, TierStep } from '../types';

/**
 * One Adventure run on the real word bank and the real ladder (no test ladder), by a perfect solver.
 * These pin what a player gets: the golden draws lock the draw for the adaptive engine (#31) to keep.
 */
const BANK = poolFor('adventure', 'medium', DIFFICULTY_ORDER);

function envFor(seed: number): SessionEnv {
  return { rng: seededRng(seed), content: { pool: poolFor, byId: wordById }, newRunId: () => 'run' };
}

const startLive = (env: SessionEnv) => startDoc('adventure', 'adventure', { bag: emptyBag(), best: null }, env) as SlotDoc;

// The rules older saves hold, written out: a saved run must not follow edits to `ADVENTURE_RULES`.
const STEPS_BEFORE_196: TierStep[] = [
  { from: 1, tier: 'easy' },
  { from: 6, tier: 'medium' },
  { from: 16, tier: 'hard' },
];
/** Before #184: easy or medium at 1:1 in levels 1-5, and no category weights. */
const DRAW_BEFORE_184: AdventureDraw = {
  kind: 'adventure',
  calibration: { levels: 5, weights: { easy: 1, medium: 1, hard: 0 } },
  after: { kind: 'schedule', steps: STEPS_BEFORE_196 },
  keep: 20,
};
/** Before #196: easy only in levels 1-5, categories by weight. */
const DRAW_BEFORE_196: AdventureDraw = {
  ...DRAW_BEFORE_184,
  calibration: { levels: 5, weights: { easy: 1, medium: 0, hard: 0 } },
  categories: { filmy: 35, cricket: 30, khana: 15, safar: 12, tyohar: 8 },
};

/** Before #31, and what the adaptive switch off still draws: easy only in levels 1-10, then the schedule. */
const DRAW_BEFORE_31: AdventureDraw = {
  ...DRAW_BEFORE_196,
  calibration: { levels: 10, weights: { easy: 1, medium: 0, hard: 0 } },
  after: {
    kind: 'schedule',
    steps: [
      { from: 1, tier: 'easy' },
      { from: 11, tier: 'medium' },
      { from: 21, tier: 'hard' },
    ],
  },
};

/** Before #243, and what the category switch off still draws: the adaptive rule, tier first, 20 records. */
const rows = (...w: [number, number, number][]) => [0.2, 0.5, 0.85].map((score, i) => ({ score, weights: { easy: w[i][0], medium: w[i][1], hard: w[i][2] } }));
const DRAW_BEFORE_243: AdventureDraw = {
  ...DRAW_BEFORE_31,
  after: {
    kind: 'adaptive',
    window: 5,
    grading: { points: { clean: 1, okay: 0.5, struggled: 0 }, cleanMaxWrong: 1, okayMaxWrong: 3, okayMaxHelps: 1, struggledMaxLives: 2 },
    bands: [
      { from: 1, rows: rows([70, 30, 0], [30, 70, 0], [0, 80, 20]) },
      { from: 21, rows: rows([70, 30, 0], [20, 60, 20], [0, 40, 60]) },
    ],
  },
};

/** A run as one saved under `draw` holds it: its first word drawn by that rule, then through a save and load. */
function startSaved(env: SessionEnv, draw: AdventureDraw): SlotDoc {
  const rules = adventureRules();
  const first = drawAdventure(emptyBag(), BANK, env.rng, { boss: false, weights: tierWeights(draw, 1, []), categories: draw.categories });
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

  it('draws normal words easy to level 9 and never easy after 10 for a clean player, with no repeat, whatever the seed', () => {
    const later = { medium: 0, hard: 0 };
    for (let s = 1; s <= 100; s += 1) {
      const env = envFor(s);
      let run = startLive(env);
      const ids = new Set<string>();
      for (let level = 1; level <= 30; level += 1) {
        const { word, isBoss } = run.run.current!;
        ids.add(word.id);
        // Levels 10 and 20 are boss rounds, which the boss rule draws, not the schedule.
        expect(isBoss).toBe(level === 10 || level === 20);
        if (!isBoss) {
          const tiers = level <= 10 ? ['easy'] : ['medium', 'hard'];
          expect(`seed ${s} level ${level}: ${tiers.includes(word.difficulty)}`).toBe(`seed ${s} level ${level}: true`);
          if (level > 20) later[word.difficulty as 'medium' | 'hard'] += 1;
        }
        for (const letter of lettersOf(word.answer)) {
          const r = reduce(run, { type: 'guess', letter }, env);
          if (r.kind === 'changed') run = r.doc;
        }
        const r = reduce(run, { type: 'continue' }, env);
        if (r.kind !== 'changed') throw new Error(`seed ${s} level ${level}: continue was ${r.kind}`);
        run = r.doc;
      }
      expect(ids.size).toBe(30);
    }
    // Flying from level 21 is 60% hard.
    expect(later.hard / (later.hard + later.medium)).toBeCloseTo(0.6, 1);
  });

  it('puts boss rounds at the ladder: levels 10, 20 and 35 first', () => {
    const ladder = ladderOf(doc.rules);
    steps.forEach((s, i) => expect(s.boss).toBe(ladder.isBossWord(i)));
    expect(steps.flatMap((s, i) => (s.boss ? [i + 1] : [])).slice(0, 3)).toEqual([10, 20, 35]);
  });

  it('draws the first 24 words of seed 7 as it did when the category rule was switched on (golden)', () => {
    expect(doc.rules.draw).toEqual(adventureRules(undefined, true, true).draw);
    expect(steps.slice(0, 24).map((s) => s.id)).toEqual(GOLDEN_SEED_7);
  });
});

describe('every category, early in a run (#243)', () => {
  const ids = Object.keys(ADVENTURE_RULES.categories) as CategoryId[];

  /** Twenty words, solving every one, with `wrong` misses first on each word of `weak`. */
  function play(seed: number, weak: CategoryId | null, start: (env: SessionEnv) => SlotDoc = startLive) {
    const env = envFor(seed);
    let doc = start(env);
    const words = [doc.run.current!.word];
    let bossForced = false;
    for (let level = 2; level <= 20; level += 1) {
      const { word } = doc.run.current!;
      const misses = word.category === weak ? [...'QZXJVWFY'].filter((l) => !word.answer.includes(l)).slice(0, 4) : [];
      for (const letter of [...misses, ...lettersOf(word.answer)]) {
        const r = reduce(doc, { type: 'guess', letter }, env);
        if (r.kind === 'changed') doc = r.doc;
      }
      const r = reduce(doc, { type: 'continue' }, env);
      if (r.kind !== 'changed') throw new Error(`seed ${seed} level ${level}: continue was ${r.kind}`);
      doc = r.doc;
      words.push(doc.run.current!.word);
      if (doc.run.current!.isBoss && doc.rules.draw.kind === 'adventure' && doc.rules.draw.byCategory) {
        const { history } = doc.assessment!;
        const needs = owedCategories(doc.rules.draw.byCategory.coverage, level, history, doc.rules.draw.categories!);
        const previous = history[history.length - 1].category;
        if (ids.some((c) => c !== previous && !needs.every((n) => keepsCoverage(n, c)))) bossForced = true;
      }
    }
    return { words, bossForced };
  }

  const timesBy = (words: { category: CategoryId }[], by: number) => Math.min(...ids.map((c) => words.slice(0, by).filter((w) => w.category === c).length));

  it.each([null, 'filmy', 'tyohar'] as const)('has all five by word 9 and each twice by word 19, weak at %s', (weak) => {
    for (let seed = 1; seed <= 150; seed += 1) {
      const { words, bossForced } = play(seed, weak);
      expect(`seed ${seed}: ${timesBy(words, 9) >= 1} ${timesBy(words, 19) >= 2}`).toBe(`seed ${seed}: true true`);
      expect(new Set(words.map((w) => w.id)).size).toBe(20);
      expect(words.filter((w, i) => i && w.category === words[i - 1].category)).toEqual([]);
      expect(words.slice(0, 9).map((w) => w.difficulty)).toEqual(Array(9).fill('easy'));
      expect(bossForced).toBe(false);
    }
  });

  it('often misses a category without the rule', () => {
    const missed = Array.from({ length: 50 }, (_, i) => play(i + 1, null, (env) => startSaved(env, DRAW_BEFORE_243))).filter(
      ({ words }) => timesBy(words, 9) < 1,
    );
    expect(missed.length).toBeGreaterThan(10);
  });
});

describe('an Adventure run saved before #243, or with the category switch off', () => {
  const { doc, steps } = playBank(7, (env) => startSaved(env, DRAW_BEFORE_243));

  it('keeps its draw: the same words from the same random numbers (golden)', () => {
    expect(doc.rules.draw).toEqual(DRAW_BEFORE_243);
    expect(adventureRules(undefined, true, false).draw).toEqual(DRAW_BEFORE_243);
    expect(steps.slice(0, 24).map((s) => s.id)).toEqual(GOLDEN_SEED_7_BEFORE_243);
  });
});

describe('an Adventure run saved before #184', () => {
  const { steps } = playBank(7, (env) => startSaved(env, DRAW_BEFORE_184));

  it('keeps its old draw: the same words from the same random numbers (golden)', () => {
    expect(steps.slice(0, 12).map((s) => s.id)).toEqual(GOLDEN_SEED_7_BEFORE_184);
    expect(steps.filter((s, i) => i && s.category === steps[i - 1].category).length).toBeLessThan(5);
  });
});

describe('an Adventure run saved before #31, or with the adaptive switch off', () => {
  const { doc, steps } = playBank(7, (env) => startSaved(env, DRAW_BEFORE_31));

  it('keeps the schedule: the same words from the same random numbers (golden)', () => {
    expect(doc.rules.draw).toEqual(DRAW_BEFORE_31);
    expect(adventureRules(undefined, false).draw).toEqual(DRAW_BEFORE_31);
    expect(steps.slice(0, 12).map((s) => s.id)).toEqual(GOLDEN_SEED_7_BEFORE_31);
  });
});

describe('an Adventure run saved before #196', () => {
  const start = (env: SessionEnv) => startSaved(env, DRAW_BEFORE_196);

  it('keeps easy words to level 5 and the old schedule after it (golden)', () => {
    const { doc, steps } = playBank(7, start);
    expect(doc.rules.draw).toEqual(DRAW_BEFORE_196);
    expect(steps.slice(0, 12).map((s) => s.id)).toEqual(GOLDEN_SEED_7_BEFORE_196);
  });

  it('takes the live rule on a new run', () => {
    const env = envFor(7);
    const r = reduce(start(env), { type: 'newRun' }, env);
    if (r.kind !== 'changed') throw new Error(r.kind);
    expect(r.doc.rules.draw).toEqual(adventureRules().draw);
    expect(r.doc.rules.draw).not.toEqual(DRAW_BEFORE_196);
  });
});

// Captured once each draw was final. They also depend on the word bank: adding, removing or re-tiering a playable
// word changes them, and then the new ids are the ones to paste here (the other tests in this file still have to
// pass as they are). The older rules are written out above, so editing `ADVENTURE_RULES` never changes their
// goldens: if one of those fails after a rules change, saved runs have broken.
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

// Before #196: easy only in levels 1-5, categories by weight.
const GOLDEN_SEED_7_BEFORE_196 = [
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

// Before #31: easy only in levels 1-10, then the schedule.
const GOLDEN_SEED_7_BEFORE_31 = [
  'khana-004',
  'tyohar-013',
  'khana-008',
  'cricket-010',
  'filmy-046',
  'tyohar-004',
  'filmy-013',
  'safar-014',
  'cricket-001',
  'filmy-069',
  'cricket-023',
  'safar-019',
];

// Before #243: easy only in levels 1-10, then the adaptive odds for a perfect solver.
const GOLDEN_SEED_7_BEFORE_243 = [
  'khana-004',
  'tyohar-013',
  'khana-008',
  'cricket-010',
  'filmy-046',
  'tyohar-004',
  'filmy-013',
  'safar-014',
  'cricket-001',
  'filmy-069',
  'cricket-023',
  'safar-019',
  'cricket-020',
  'filmy-024',
  'cricket-025',
  'filmy-058',
  'cricket-022',
  'safar-016',
  'cricket-021',
  'safar-032',
  'khana-023',
  'cricket-032',
  'filmy-017',
  'safar-027',
];

// The live rule: coverage, then each category's own lean, for a perfect solver.
const GOLDEN_SEED_7 = [
  'khana-004',
  'cricket-010',
  'tyohar-013',
  'cricket-001',
  'safar-014',
  'cricket-005',
  'filmy-046',
  'cricket-014',
  'safar-003',
  'filmy-069',
  'cricket-023',
  'filmy-024',
  'khana-023',
  'filmy-058',
  'khana-049',
  'filmy-017',
  'safar-019',
  'filmy-050',
  'tyohar-022',
  'khana-060',
  'cricket-032',
  'khana-019',
  'cricket-020',
  'tyohar-030',
];
