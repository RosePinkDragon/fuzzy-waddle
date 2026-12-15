import { seededRng } from '../rng';
import { bossScore, drawBoss, drawNext, drawScheduled, emptyBag, refill, startingBag, type BagState } from '../shuffleBag';
import type { Difficulty, TierStep, Word } from '../types';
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
