import { seededRng } from '../rng';
import { bossScore, drawAdventure, drawBoss, drawNext, drawScheduled, emptyBag, refill, startingBag, type BagState } from '../shuffleBag';
import type { CategoryId, Difficulty, TierStep, Word } from '../types';
import { word } from './helpers';

const ids = Array.from({ length: 12 }, (_, i) => `w-${i}`);

describe('shuffle bag', () => {
  it('does not repeat a word until the pool is used up', () => {
    const rng = seededRng(1);
    let bag: BagState = emptyBag();
    const seen: string[] = [];
    for (let i = 0; i < ids.length; i += 1) {
      const r = drawNext(bag, ids, rng);
      seen.push(r.id);
      bag = r.bag;
    }
    expect(new Set(seen).size).toBe(ids.length);
    expect(bag.remaining).toHaveLength(0);
  });

  it('refills when empty and never starts the new cycle with the last word', () => {
    for (let seed = 0; seed < 50; seed += 1) {
      const rng = seededRng(seed);
      const bag: BagState = { remaining: [], last: 'w-3' };
      expect(drawNext(bag, ids, rng).id).not.toBe('w-3');
    }
  });

  it('survives a save/load round trip (plain JSON)', () => {
    const rng = seededRng(7);
    const first = drawNext(emptyBag(), ids, rng);
    const restored = JSON.parse(JSON.stringify(first.bag)) as BagState;
    const second = drawNext(restored, ids, rng);
    expect(second.id).not.toBe(first.id);
    expect(second.bag.remaining).toHaveLength(ids.length - 2);
  });

  it('drops words that were removed from the word bank', () => {
    const bag: BagState = { remaining: ['gone-1', 'w-1', 'gone-2'] };
    const r = drawNext(bag, ids, seededRng(3));
    expect(r.id).toBe('w-1');
    expect(r.bag.remaining).toEqual([]);
  });

  it('shuffles differently with different seeds', () => {
    expect(refill(ids, seededRng(1))).not.toEqual(refill(ids, seededRng(2)));
  });

  it('throws on an empty pool', () => {
    expect(() => drawNext(emptyBag(), [], seededRng(1))).toThrow();
  });
});

describe('boss draw', () => {
  const pool = [
    word('PK', 'easy', 'a'),
    word('DON', 'easy', 'b'),
    word('KUCH KUCH HOTA HAI', 'easy', 'c'),
    word('ANDHADHUN', 'hard', 'd'),
    word('SATYA', 'hard', 'e'),
    word('QUEEN', 'medium', 'f'),
  ];

  it('prefers harder, longer words', () => {
    expect(bossScore(pool[3])).toBeGreaterThan(bossScore(pool[2]));
    expect(bossScore(pool[2])).toBeGreaterThan(bossScore(pool[0]));
  });

  it('picks from the top candidates still in the bag and removes it', () => {
    const top = new Set(['d', 'e', 'f']);
    for (let seed = 0; seed < 30; seed += 1) {
      const bag: BagState = { remaining: pool.map((w) => w.id) };
      const r = drawBoss(bag, pool, seededRng(seed), 3);
      expect(top.has(r.id)).toBe(true);
      expect(r.bag.remaining).not.toContain(r.id);
      expect(r.bag.remaining).toHaveLength(pool.length - 1);
    }
  });

  it('only considers words left in the bag', () => {
    const bag: BagState = { remaining: ['a', 'b', 'c'] };
    expect(drawBoss(bag, pool, seededRng(1), 1).id).toBe('c');
  });
});

describe('scheduled draw', () => {
  // e0-e5 easy, m0-m3 medium, h0-h1 hard.
  const tiered = (): Word[] => [
    ...Array.from({ length: 6 }, (_, i) => word(`EASY ${i}`, 'easy', `e${i}`)),
    ...Array.from({ length: 4 }, (_, i) => word(`MEDIUM ${i}`, 'medium', `m${i}`)),
    ...Array.from({ length: 2 }, (_, i) => word(`HARD ${i}`, 'hard', `h${i}`)),
  ];
  const tierOf = (pool: Word[], id: string) => pool.find((w) => w.id === id)!.difficulty;
  const bagOf = (pool: Word[], ...tiers: Difficulty[]): BagState => ({ remaining: pool.filter((w) => tiers.includes(w.difficulty)).map((w) => w.id) });

  it('draws only the target tier while that tier has unused words', () => {
    const pool = tiered();
    for (let seed = 0; seed < 20; seed += 1) {
      const rng = seededRng(seed);
      let bag = emptyBag();
      for (let i = 0; i < 6; i += 1) {
        const r = drawScheduled(bag, pool, rng, 'easy');
        expect(tierOf(pool, r.id)).toBe('easy');
        bag = r.bag;
      }
      expect(bag.remaining.every((id) => tierOf(pool, id) !== 'easy')).toBe(true);
    }
  });

  it('never repeats a word across a whole pool, whatever the targets', () => {
    const pool = tiered();
    const targets: Difficulty[] = ['hard', 'easy', 'hard', 'hard', 'medium', 'easy', 'hard', 'easy', 'easy', 'medium', 'easy', 'easy'];
    for (let seed = 0; seed < 20; seed += 1) {
      const rng = seededRng(seed);
      let bag = emptyBag();
      const seen: string[] = [];
      for (const target of targets) {
        const r = drawScheduled(bag, pool, rng, target);
        seen.push(r.id);
        bag = r.bag;
      }
      expect(new Set(seen).size).toBe(pool.length);
      expect(bag.remaining).toEqual([]);
    }
  });

  it('falls back to the nearest tier, a tie going to the easier one', () => {
    const pool = tiered();
    const rng = seededRng(2);
    // Medium target, no medium left: easy and hard are both one step away only for medium, so easy wins.
    expect(tierOf(pool, drawScheduled(bagOf(pool, 'easy', 'hard'), pool, rng, 'medium').id)).toBe('easy');
    expect(tierOf(pool, drawScheduled(bagOf(pool, 'hard'), pool, rng, 'medium').id)).toBe('hard');
    // Easy target with no easy left takes medium before hard; hard target takes medium before easy.
    expect(tierOf(pool, drawScheduled(bagOf(pool, 'medium', 'hard'), pool, rng, 'easy').id)).toBe('medium');
    expect(tierOf(pool, drawScheduled(bagOf(pool, 'easy', 'medium'), pool, rng, 'hard').id)).toBe('medium');
    expect(tierOf(pool, drawScheduled(bagOf(pool, 'easy'), pool, rng, 'hard').id)).toBe('easy');
  });

  it('refills only when the bag is empty, and the refill does not start with the last word', () => {
    const pool = tiered();
    const partial = drawScheduled({ remaining: ['m1'], last: 'e0' }, pool, seededRng(1), 'easy');
    expect(partial.id).toBe('m1');
    expect(partial.bag.remaining).toEqual([]);
    for (let seed = 0; seed < 50; seed += 1) {
      const r = drawScheduled({ remaining: [], last: 'e3' }, pool, seededRng(seed), 'easy');
      expect(r.id).not.toBe('e3');
      expect(r.bag.remaining).toHaveLength(pool.length - 1);
    }
  });

  it('drops ids that left the pool, and does not change its input', () => {
    const pool = tiered();
    const bag: BagState = { remaining: ['gone', 'm2', 'e1'], last: 'h0' };
    const copy = JSON.parse(JSON.stringify(bag));
    const r = drawScheduled(bag, pool, seededRng(3), 'easy');
    expect(r.id).toBe('e1');
    expect(r.bag).toEqual({ remaining: ['m2'], last: 'e1' });
    expect(bag).toEqual(copy);
  });

  it('gives every word of the tier a chance to come first', () => {
    const pool = tiered();
    const first = new Set<string>();
    for (let seed = 0; seed < 200; seed += 1) first.add(drawScheduled(emptyBag(), pool, seededRng(seed), 'easy').id);
    expect([...first].sort()).toEqual(['e0', 'e1', 'e2', 'e3', 'e4', 'e5']);
  });

  it('matches drawNext, in ids and in how much randomness it uses, when the pool is one tier', () => {
    const pool = Array.from({ length: 8 }, (_, i) => word(`EASY ${i}`, 'easy', `e${i}`));
    const poolIds = pool.map((w) => w.id);
    const a = seededRng(9);
    const b = seededRng(9);
    let bagA: BagState = emptyBag();
    let bagB: BagState = emptyBag();
    for (let i = 0; i < 20; i += 1) {
      const x = drawNext(bagA, poolIds, a);
      const y = drawScheduled(bagB, pool, b, 'easy');
      expect(y).toEqual(x);
      bagA = x.bag;
      bagB = y.bag;
    }
    expect(b()).toBe(a());
  });

  it('throws on an empty pool', () => {
    expect(() => drawScheduled(emptyBag(), [], seededRng(1), 'easy')).toThrow();
  });
});

describe('start of a scheduled run', () => {
  // e0-e5 easy, m0-m3 medium.
  const pool: Word[] = [
    ...Array.from({ length: 6 }, (_, i) => word(`EASY ${i}`, 'easy', `e${i}`)),
    ...Array.from({ length: 4 }, (_, i) => word(`MEDIUM ${i}`, 'medium', `m${i}`)),
  ];
  const steps: TierStep[] = [
    { from: 1, tier: 'easy' },
    { from: 4, tier: 'medium' },
  ];
  const bag = (...remaining: string[]): BagState => ({ remaining, last: 'e0' });

  it('keeps a bag that still holds as many unused easy words as the first step covers', () => {
    const carried = bag('e1', 'e2', 'e3', 'm0');
    expect(startingBag(carried, pool, steps)).toBe(carried);
  });

  it('starts a fresh cycle, keeping the last word, when the first tier has too few unused words', () => {
    expect(startingBag(bag('e1', 'e2', 'm0', 'm1', 'm2'), pool, steps)).toEqual({ remaining: [], last: 'e0' });
    expect(startingBag({ remaining: ['m0'] }, pool, steps)).toEqual({ remaining: [] });
  });

  it('counts only the first tier, and only words that are still in the pool', () => {
    expect(startingBag(bag('e1', 'e2', 'gone-1', 'gone-2'), pool, steps).remaining).toEqual([]);
  });

  it('never resets on a one-step schedule while the bag holds the whole first tier, and caps the need at the tier size', () => {
    const one: TierStep[] = [{ from: 1, tier: 'medium' }];
    expect(startingBag(bag('m0', 'm1', 'm2', 'm3'), pool, one).remaining).toHaveLength(4);
    expect(startingBag(bag('m0', 'm1', 'm2'), pool, one).remaining).toEqual([]);
  });

  it('never resets when the pool has no word of the first tier', () => {
    const noEasy = pool.filter((w) => w.difficulty !== 'easy');
    const carried = bag('m0');
    expect(startingBag(carried, noEasy, steps)).toBe(carried);
  });

  it('does not change the bag it is given', () => {
    const carried = bag('e1', 'm0');
    const copy = JSON.parse(JSON.stringify(carried));
    startingBag(carried, pool, steps);
    expect(carried).toEqual(copy);
  });
});

describe('draws are unchanged from main', () => {
  // Captured from origin/main before drawBoss's ranking moved into a shared helper: a bag carried across
  // 14 draws (so it refills once) over 11 words, for seeds 1-3.
  const pool = [
    word('PK', 'easy', 'e0'), word('DON', 'easy', 'e1'), word('KUCH KUCH HOTA HAI', 'easy', 'e2'), word('SHOLAY', 'easy', 'e3'),
    word('QUEEN', 'medium', 'm0'), word('LAGAAN', 'medium', 'm1'), word('DANGAL', 'medium', 'm2'), word('3 IDIOTS', 'medium', 'm3'),
    word('ANDHADHUN', 'hard', 'h0'), word('SATYA', 'hard', 'h1'), word('GANGS OF WASSEYPUR', 'hard', 'h2'),
  ];
  const targets: Difficulty[] = ['easy', 'easy', 'medium', 'hard', 'hard', 'easy', 'medium', 'medium', 'hard', 'easy', 'easy', 'medium', 'hard', 'hard'];
  const expected = {
    boss: {
      1: ['h0', 'h1', 'h2', 'm2', 'm3', 'm1', 'e2', 'm0', 'e1', 'e0', 'e3', 'h2', 'm3', 'h1'],
      2: ['h1', 'h2', 'm3', 'm1', 'm2', 'h0', 'e3', 'e2', 'e0', 'm0', 'e1', 'h0', 'h2', 'm3'],
      3: ['h2', 'h0', 'm3', 'm2', 'm0', 'e2', 'h1', 'e1', 'm1', 'e0', 'e3', 'h0', 'm2', 'h2'],
    },
    scheduled: {
      1: ['e2', 'e3', 'm1', 'h1', 'h0', 'e1', 'm3', 'm0', 'h2', 'e0', 'm2', 'm3', 'h1', 'h2'],
      2: ['e0', 'e1', 'm1', 'h2', 'h1', 'e2', 'm3', 'm2', 'h0', 'e3', 'm0', 'm3', 'h1', 'h2'],
      3: ['e1', 'e3', 'm2', 'h0', 'h2', 'e2', 'm1', 'm0', 'h1', 'e0', 'm3', 'm1', 'h1', 'h2'],
    },
  };

  it.each([1, 2, 3] as const)('drawBoss gives the same words for seed %i', (seed) => {
    const rng = seededRng(seed);
    let bag = emptyBag();
    const got: string[] = [];
    for (let i = 0; i < 14; i += 1) {
      const r = drawBoss(bag, pool, rng, 3);
      got.push(r.id);
      bag = r.bag;
    }
    expect(got).toEqual(expected.boss[seed]);
  });

  it.each([1, 2, 3] as const)('drawScheduled gives the same words for seed %i', (seed) => {
    const rng = seededRng(seed);
    let bag = emptyBag();
    const got: string[] = [];
    for (const target of targets) {
      const r = drawScheduled(bag, pool, rng, target);
      got.push(r.id);
      bag = r.bag;
    }
    expect(got).toEqual(expected.scheduled[seed]);
  });
});

describe('adventure draw', () => {
  const inCategory = (answer: string, difficulty: Difficulty, id: string, category: CategoryId): Word => ({ ...word(answer, difficulty, id), category });
  // Five categories, each with 3 easy, 2 medium and 2 hard words.
  const CATS: CategoryId[] = ['filmy', 'khana', 'safar', 'cricket', 'tyohar'];
  const mixed = (cats: CategoryId[] = CATS): Word[] =>
    cats.flatMap((c) =>
      (['easy', 'easy', 'easy', 'medium', 'medium', 'hard', 'hard'] as Difficulty[]).map((d, i) => inCategory(`${c} ${i}`.toUpperCase(), d, `${c}-${i}`, c)),
    );
  const catOf = (pool: Word[], id: string) => pool.find((w) => w.id === id)!.category;
  const tierOf = (pool: Word[], id: string) => pool.find((w) => w.id === id)!.difficulty;
  const weights = (tier: Difficulty) => ({ easy: 0, medium: 0, hard: 0, [tier]: 1 });
  const all = (pool: Word[]): BagState => ({ remaining: pool.map((w) => w.id) });

  it('never draws the previous category while another has an unused word, whatever the tier', () => {
    const pool = mixed();
    const order: Difficulty[] = ['easy', 'medium', 'hard'];
    for (let seed = 0; seed < 40; seed += 1) {
      const rng = seededRng(seed);
      let bag = emptyBag();
      let prev: CategoryId | undefined;
      for (let i = 0; i < pool.length; i += 1) {
        const boss = i % 7 === 6;
        const r = drawAdventure(bag, pool, rng, { boss, weights: weights(order[i % 3]), avoid: prev });
        const left = bag.remaining.length ? bag.remaining : pool.map((w) => w.id);
        if (prev && left.some((id) => catOf(pool, id) !== prev)) expect(catOf(pool, r.id)).not.toBe(prev);
        prev = catOf(pool, r.id);
        bag = r.bag;
      }
    }
  });

  it('draws from the previous category when it is the only one left, with no refill and no repeat', () => {
    const pool = mixed(['filmy', 'khana']);
    const onlyFilmy: BagState = { remaining: pool.filter((w) => w.category === 'filmy').map((w) => w.id), last: 'khana-0' };
    for (const boss of [false, true]) {
      const r = drawAdventure(onlyFilmy, pool, seededRng(3), { boss, weights: weights('easy'), avoid: 'filmy' });
      expect(catOf(pool, r.id)).toBe('filmy');
      expect(r.bag.remaining).toHaveLength(onlyFilmy.remaining.length - 1);
      expect(r.bag.remaining.every((id) => onlyFilmy.remaining.includes(id))).toBe(true);
    }
  });

  it('lets the category rule outrank the tier, and the tier fall back within the other categories', () => {
    const pool = mixed(['filmy', 'khana']);
    // Easy is wanted, but the only easy words left are filmy: the previous category loses.
    const bag: BagState = { remaining: ['filmy-0', 'filmy-1', 'khana-3', 'khana-5'] };
    for (let seed = 0; seed < 20; seed += 1) {
      const r = drawAdventure(bag, pool, seededRng(seed), { boss: false, weights: weights('easy'), avoid: 'filmy' });
      expect(r.id).toBe('khana-3');
    }
    // Hard wanted and a hard filmy word waits, but khana has only medium left: medium (nearest) wins.
    const r = drawAdventure({ remaining: ['filmy-5', 'khana-3'] }, pool, seededRng(1), { boss: false, weights: weights('hard'), avoid: 'filmy' });
    expect(r.id).toBe('khana-3');
  });

  it('draws the picked tier, with a tie in the fallback going to the easier tier', () => {
    const pool = mixed();
    for (const tier of ['easy', 'medium', 'hard'] as const) {
      for (let seed = 0; seed < 10; seed += 1) {
        const r = drawAdventure(all(pool), pool, seededRng(seed), { boss: false, weights: weights(tier) });
        expect(tierOf(pool, r.id)).toBe(tier);
      }
    }
    const noMedium = pool.filter((w) => w.difficulty !== 'medium');
    expect(tierOf(noMedium, drawAdventure(all(noMedium), noMedium, seededRng(1), { boss: false, weights: weights('medium') }).id)).toBe('easy');
    const hardOnly = pool.filter((w) => w.difficulty === 'hard');
    expect(tierOf(hardOnly, drawAdventure(all(hardOnly), hardOnly, seededRng(1), { boss: false, weights: weights('easy') }).id)).toBe('hard');
  });

  it('uses the calibration weights: easy and medium at 1:1, never hard', () => {
    const pool = mixed();
    const tally = { easy: 0, medium: 0, hard: 0 };
    for (let seed = 0; seed < 400; seed += 1) {
      tally[tierOf(pool, drawAdventure(all(pool), pool, seededRng(seed), { boss: false, weights: { easy: 1, medium: 1, hard: 0 } }).id)] += 1;
    }
    expect(tally.hard).toBe(0);
    expect(tally.easy / 400).toBeGreaterThan(0.4);
    expect(tally.easy / 400).toBeLessThan(0.6);
  });

  it('draws a boss word only from the top candidates by score among the eligible words', () => {
    const pool = mixed();
    for (let seed = 0; seed < 40; seed += 1) {
      const avoid = CATS[seed % CATS.length];
      const eligible = pool.filter((w) => w.category !== avoid);
      const top = new Set([...eligible].sort((a, b) => bossScore(b) - bossScore(a)).slice(0, 3).map((w) => w.id));
      const r = drawAdventure(all(pool), pool, seededRng(seed), { boss: true, candidates: 3, weights: weights('easy'), avoid });
      expect(top.has(r.id)).toBe(true);
      expect(catOf(pool, r.id)).not.toBe(avoid);
    }
  });

  it('never repeats within a pool-sized run and refills only when the bag is empty', () => {
    const pool = mixed();
    for (let seed = 0; seed < 20; seed += 1) {
      const rng = seededRng(seed);
      let bag = emptyBag();
      const seen: string[] = [];
      let prev: CategoryId | undefined;
      for (let i = 0; i < pool.length; i += 1) {
        const r = drawAdventure(bag, pool, rng, { boss: i % 9 === 8, weights: weights(i % 2 ? 'hard' : 'easy'), avoid: prev });
        if (i > 0) expect(r.bag.remaining).toHaveLength(bag.remaining.length - 1);
        seen.push(r.id);
        prev = catOf(pool, r.id);
        bag = r.bag;
      }
      expect(new Set(seen).size).toBe(pool.length);
      expect(bag.remaining).toEqual([]);
    }
  });

  it('refills an empty bag without starting with the last word, in a one-word pool too', () => {
    const pool = mixed();
    for (let seed = 0; seed < 50; seed += 1) {
      const r = drawAdventure({ remaining: [], last: 'filmy-0' }, pool, seededRng(seed), { boss: seed % 2 === 0, weights: weights('easy') });
      expect(r.id).not.toBe('filmy-0');
      expect(r.bag.remaining).toHaveLength(pool.length - 1);
    }
    const one = [pool[0]];
    expect(drawAdventure({ remaining: [], last: pool[0].id }, one, seededRng(1), { boss: false, weights: weights('easy') }).id).toBe(pool[0].id);
  });

  it('drops ids that left the pool, does not mutate its input and uses one rng() per ordinary draw', () => {
    const pool = mixed(['filmy', 'khana']);
    const bag: BagState = { remaining: ['gone-1', 'khana-0', 'gone-2', 'filmy-1'], last: 'x' };
    const before = JSON.stringify(bag);
    let calls = 0;
    const base = seededRng(5);
    const r = drawAdventure(bag, pool, () => ((calls += 1), base()), { boss: false, weights: weights('easy'), avoid: 'khana' });
    expect(r.id).toBe('filmy-1');
    expect(r.bag.remaining).toEqual(['khana-0']);
    expect(JSON.stringify(bag)).toBe(before);
    expect(calls).toBe(1);
  });

  it('throws on an empty pool', () => {
    expect(() => drawAdventure(emptyBag(), [], seededRng(1), { boss: false, weights: weights('easy') })).toThrow();
  });

  it('never returns the last word straight after a refill, over 200 seeds', () => {
    const pool = Array.from({ length: 4 }, (_, i) => inCategory(`EASY ${i}`, 'easy', `e${i}`, 'filmy'));
    for (let seed = 0; seed < 200; seed += 1) {
      const r = drawAdventure({ remaining: [], last: 'e0' }, pool, seededRng(seed), { boss: false, weights: weights('easy') });
      expect(r.id).not.toBe('e0');
    }
  });

  it('treats a bag of ids that left the pool as empty, refills, and keeps every pool word', () => {
    const pool = Array.from({ length: 3 }, (_, i) => inCategory(`EASY ${i}`, 'easy', `p${i}`, 'filmy'));
    const poolIds = pool.map((w) => w.id).sort();
    const r = drawAdventure({ remaining: ['gone1', 'gone2'] }, pool, seededRng(4), { boss: false, weights: weights('easy') });
    expect(poolIds).toContain(r.id);
    expect(r.bag.remaining).not.toContain('gone1');
    expect(r.bag.remaining).not.toContain('gone2');
    expect([r.id, ...r.bag.remaining].sort()).toEqual(poolIds);
  });

  it('makes exactly one rng() call on a boss draw from a bag that does not need a refill', () => {
    const pool = mixed(['filmy', 'khana']);
    const base = seededRng(6);
    let calls = 0;
    const bag: BagState = { remaining: pool.map((w) => w.id) };
    const r = drawAdventure(bag, pool, () => ((calls += 1), base()), { boss: true, candidates: 3, weights: weights('easy') });
    expect(pool.map((w) => w.id)).toContain(r.id);
    expect(calls).toBe(1);
  });

  describe('by category (#243)', () => {
    const categories = { filmy: 35, cricket: 30, khana: 15, safar: 12, tyohar: 8 };
    const every = (tier: Difficulty) => Object.fromEntries(CATS.map((c) => [c, weights(tier)])) as Record<CategoryId, ReturnType<typeof weights>>;
    const byCategory = { tiers: { ...every('easy'), khana: weights('hard') }, coverage: [] };

    it('picks the category first, then the tier by that category\'s own weights, with two rng calls', () => {
      const pool = mixed();
      const seen = new Set<CategoryId>();
      for (let seed = 0; seed < 100; seed += 1) {
        const base = seededRng(seed);
        let calls = 0;
        const r = drawAdventure(all(pool), pool, () => ((calls += 1), base()), { boss: false, weights: weights('medium'), categories, byCategory });
        const category = catOf(pool, r.id);
        seen.add(category);
        expect(tierOf(pool, r.id)).toBe(category === 'khana' ? 'hard' : 'easy');
        expect(calls).toBe(2);
      }
      expect(seen.size).toBe(5);
    });

    it('takes the nearest tier inside the picked category when its own tier is used up', () => {
      const pool = mixed(['filmy', 'khana']);
      const bag = { remaining: pool.map((w) => w.id).filter((id) => !(catOf(pool, id) === 'khana' && tierOf(pool, id) === 'hard')) };
      const r = drawAdventure(bag, pool, seededRng(1), { boss: false, weights: weights('easy'), categories, byCategory, avoid: 'filmy' });
      expect([catOf(pool, r.id), tierOf(pool, r.id)]).toEqual(['khana', 'medium']);
    });

    it('gives a boss word the category share but no tier weights', () => {
      const pool = mixed();
      for (let seed = 0; seed < 40; seed += 1) {
        const draw = (tier: Difficulty) =>
          drawAdventure(all(pool), pool, seededRng(seed), { boss: true, candidates: 2, weights: weights(tier), categories, byCategory: { tiers: every(tier), coverage: [] } });
        expect(draw('easy')).toEqual(draw('hard'));
        expect(tierOf(pool, draw('easy').id)).toBe('hard');
      }
      const onlyKhana = { filmy: 0, cricket: 0, khana: 1, safar: 0, tyohar: 0 };
      expect(catOf(pool, drawAdventure(all(pool), pool, seededRng(2), { boss: true, weights: weights('easy'), categories: onlyKhana, byCategory }).id)).toBe('khana');
    });

    it('draws an owed category when only just enough levels are left, on a boss word too', () => {
      const pool = mixed();
      const coverage = [{ left: 1, owed: { tyohar: 1 } }];
      for (let seed = 0; seed < 40; seed += 1) {
        for (const boss of [false, true]) {
          const r = drawAdventure(all(pool), pool, seededRng(seed), { boss, weights: weights('easy'), categories, avoid: 'filmy', byCategory: { ...byCategory, coverage } });
          expect(catOf(pool, r.id)).toBe('tyohar');
        }
      }
    });

    it('owes nothing for a category with no word left, and never draws the previous category to pay a debt', () => {
      const pool = mixed();
      const noTyohar = { remaining: pool.map((w) => w.id).filter((id) => catOf(pool, id) !== 'tyohar') };
      const coverage = [{ left: 1, owed: { tyohar: 2 } }];
      const drawn = new Set<CategoryId>();
      for (let seed = 0; seed < 100; seed += 1) {
        drawn.add(catOf(pool, drawAdventure(noTyohar, pool, seededRng(seed), { boss: false, weights: weights('easy'), categories, byCategory: { ...byCategory, coverage } }).id));
        const r = drawAdventure(all(pool), pool, seededRng(seed), { boss: false, weights: weights('easy'), categories, avoid: 'tyohar', byCategory: { ...byCategory, coverage } });
        expect(catOf(pool, r.id)).not.toBe('tyohar');
      }
      expect(drawn.size).toBe(4);
      // The word tyohar can't be paid doesn't stop khana's from being forced.
      const both = { ...byCategory, coverage: [{ left: 1, owed: { tyohar: 1, khana: 1 } }] };
      for (let seed = 0; seed < 40; seed += 1) {
        expect(catOf(pool, drawAdventure(noTyohar, pool, seededRng(seed), { boss: false, weights: weights('easy'), categories, byCategory: both }).id)).toBe('khana');
      }
    });
  });

  describe('with category weights', () => {
    const categories = { filmy: 35, cricket: 30, khana: 15, safar: 12, tyohar: 8 };

    it('draws every word easy while an easy one is left, never repeating a category while another has a word', () => {
      const pool = mixed();
      for (let seed = 0; seed < 40; seed += 1) {
        const rng = seededRng(seed);
        let bag = emptyBag();
        let prev: CategoryId | undefined;
        for (let i = 0; i < pool.length; i += 1) {
          const left = bag.remaining.length ? bag.remaining : pool.map((w) => w.id);
          const others = left.filter((id) => catOf(pool, id) !== prev);
          const eligible = others.length ? others : left;
          const r = drawAdventure(bag, pool, rng, { boss: false, weights: weights('easy'), categories, avoid: prev });
          expect(eligible).toContain(r.id);
          if (eligible.some((id) => tierOf(pool, id) === 'easy')) expect(tierOf(pool, r.id)).toBe('easy');
          prev = catOf(pool, r.id);
          bag = r.bag;
        }
        expect(bag.remaining).toEqual([]);
      }
    });

    it('takes a medium word from another category when only the avoided one has easy words left', () => {
      const pool = mixed(['filmy', 'khana', 'safar']);
      const bag: BagState = { remaining: ['filmy-0', 'filmy-1', 'khana-3', 'safar-5'] };
      for (let seed = 0; seed < 20; seed += 1) {
        expect(drawAdventure(bag, pool, seededRng(seed), { boss: false, weights: weights('easy'), categories, avoid: 'filmy' }).id).toBe('khana-3');
      }
    });

    it('weighs the categories by the tier: only those with a word of it compete', () => {
      const pool = mixed(['filmy', 'khana']);
      // Only khana has an easy word left, so the heavier filmy is not picked.
      const bag: BagState = { remaining: ['filmy-3', 'filmy-5', 'khana-0'] };
      for (let seed = 0; seed < 20; seed += 1) {
        expect(drawAdventure(bag, pool, seededRng(seed), { boss: false, weights: weights('easy'), categories }).id).toBe('khana-0');
      }
    });

    it('skips a weight 0 category until no weighted one has a word', () => {
      const pool = mixed(['filmy', 'khana']);
      const noKhana = { ...categories, khana: 0 };
      for (const boss of [false, true]) {
        // Filmy is weighted but has no easy word left; it still comes before the weight 0 khana.
        const bag: BagState = { remaining: ['filmy-3', 'khana-0'] };
        expect(drawAdventure(bag, pool, seededRng(1), { boss, weights: weights('easy'), categories: noKhana }).id).toBe('filmy-3');
        expect(drawAdventure({ remaining: ['khana-0'] }, pool, seededRng(1), { boss, weights: weights('easy'), categories: noKhana }).id).toBe('khana-0');
      }
      // The no-repeat rule outranks the weights.
      const r = drawAdventure({ remaining: ['filmy-0', 'khana-0'] }, pool, seededRng(1), { boss: false, weights: weights('easy'), categories: noKhana, avoid: 'filmy' });
      expect(r.id).toBe('khana-0');
    });

    it.each([false, true])('draws the categories by weight, boss %s, and among the others when one is avoided', (boss) => {
      const pool = mixed();
      const rng = seededRng(21);
      const share = (avoid?: CategoryId) => {
        const tally: Record<string, number> = {};
        for (let i = 0; i < 4000; i += 1) {
          const c = catOf(pool, drawAdventure(all(pool), pool, rng, { boss, weights: weights('easy'), categories, avoid }).id);
          tally[c] = (tally[c] ?? 0) + 1;
        }
        return (c: CategoryId) => (tally[c] ?? 0) / 4000;
      };
      const open = share();
      for (const c of CATS) expect(open(c)).toBeCloseTo(categories[c] / 100, 1);
      const notFilmy = share('filmy');
      expect(notFilmy('filmy')).toBe(0);
      expect(notFilmy('cricket')).toBeCloseTo(30 / 65, 1);
    });

    it('takes a boss word from the top candidates of the picked category', () => {
      const pool = mixed();
      for (let seed = 0; seed < 40; seed += 1) {
        const r = drawAdventure(all(pool), pool, seededRng(seed), { boss: true, candidates: 3, weights: weights('easy'), categories, avoid: 'khana' });
        const own = pool.filter((w) => w.category === catOf(pool, r.id));
        const top = [...own].sort((a, b) => bossScore(b) - bossScore(a)).slice(0, 3).map((w) => w.id);
        expect(top).toContain(r.id);
        expect(catOf(pool, r.id)).not.toBe('khana');
      }
    });

    it.each([false, true])('makes exactly two rng() calls, boss %s', (boss) => {
      const pool = mixed();
      const rng = jest.fn(seededRng(5));
      drawAdventure(all(pool), pool, rng, { boss, weights: weights('easy'), categories });
      expect(rng).toHaveBeenCalledTimes(2);
    });
  });
});
