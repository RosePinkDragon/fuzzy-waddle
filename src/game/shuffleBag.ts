import { BOSS_CANDIDATES } from './config';
import { lettersOf } from './answer';
import { pickTier, type TierWeights } from './adventure';
import { nearestTiers } from './difficulty';
import { shuffle, pick } from './rng';
import type { CategoryId, Difficulty, Rng, TierStep, Word } from './types';

/**
 * One bag per theme + mode. The bag holds the word IDs not yet played in
 * the current cycle, so nothing repeats until the whole pool has been used.
 * It is plain data so it can be saved between runs.
 */
export interface BagState {
  remaining: string[];
  /** Last word drawn, so a refilled bag does not start with it again. */
  last?: string;
}

export const emptyBag = (): BagState => ({ remaining: [] });

/** A fresh shuffled cycle of the pool, never starting with `avoid` when there is a choice. */
export function refill(poolIds: readonly string[], rng: Rng, avoid?: string): string[] {
  const order = shuffle(poolIds, rng);
  if (avoid && order.length > 1 && order[0] === avoid) {
    const swap = 1 + Math.floor(rng() * (order.length - 1));
    [order[0], order[swap]] = [order[swap], order[0]];
  }
  return order;
}

/** Drops IDs that are no longer in the pool (word bank edits) and refills when empty. */
function usable(bag: BagState, poolIds: readonly string[], rng: Rng): string[] {
  const inPool = new Set(poolIds);
  const remaining = bag.remaining.filter((id) => inPool.has(id));
  return remaining.length ? remaining : refill(poolIds, rng, bag.last);
}

/** Draws the next word ID. */
export function drawNext(bag: BagState, poolIds: readonly string[], rng: Rng): { id: string; bag: BagState } {
  if (!poolIds.length) throw new Error('Cannot draw from an empty pool');
  const remaining = usable(bag, poolIds, rng);
  const [id, ...rest] = remaining;
  return { id, bag: { remaining: rest, last: id } };
}

/**
 * Draws the next word of a tier for a scheduled level. It takes the first unused word of the target
 * tier, or of the nearest tier that has one (a tie goes to the easier tier), so nothing repeats while
 * any unused word is left; the bag refills only when it is empty. The bag is a uniform shuffle, so the
 * first match is a uniformly random unused word of that tier, and no extra randomness is used.
 * A refill never hands back the word just played when another word is available, as in `drawNext`.
 * On a bag of one tier it gives the same word as `drawNext`.
 */
export function drawScheduled(
  bag: BagState,
  pool: readonly Word[],
  rng: Rng,
  tier: Difficulty,
): { id: string; bag: BagState } {
  if (!pool.length) throw new Error('Cannot draw from an empty pool');
  const byId = new Map(pool.map((w) => [w.id, w]));
  const remaining = usable(bag, [...byId.keys()], rng);
  const refilled = !bag.remaining.some((id) => byId.has(id));
  const eligible = refilled && remaining.length > 1 ? remaining.filter((id) => id !== bag.last) : remaining;
  for (const t of nearestTiers(tier)) {
    const id = eligible.find((candidate) => byId.get(candidate)!.difficulty === t);
    if (id !== undefined) return { id, bag: { remaining: remaining.filter((r) => r !== id), last: id } };
  }
  throw new Error('No word of any tier is left to draw');
}

/**
 * The bag a scheduled run starts from. When the carried bag has fewer unused words of the first step's
 * tier than that step covers (its levels, at most the tier's size), the run would open on a harder tier,
 * so a fresh cycle starts and levels 1-5 are always easy. `startDoc` and the simulator's `simulateRun` both call it. This is the one place a word can come back
 * before its whole category has been used (invariant 2, relaxed for Classic); inside a run nothing repeats until the bag empties.
 */
export function startingBag(bag: BagState, pool: readonly Word[], steps: readonly TierStep[]): BagState {
  const first = steps[0];
  const inTier = new Set(pool.filter((w) => w.difficulty === first.tier).map((w) => w.id));
  const covers = steps.length > 1 ? steps[1].from - first.from : inTier.size;
  const unused = bag.remaining.filter((id) => inTier.has(id)).length;
  return unused >= Math.min(covers, inTier.size) ? bag : { remaining: [], ...(bag.last ? { last: bag.last } : {}) };
}

const DIFFICULTY_RANK = { easy: 0, medium: 1, hard: 2 } as const;

/** Higher means a better boss round: harder first, then more distinct letters, then longer. */
export function bossScore(word: Word): number {
  const letters = word.answer.replace(/[^A-Z]/g, '').length;
  return DIFFICULTY_RANK[word.difficulty] * 1000 + lettersOf(word.answer).size * 20 + letters;
}

/** The `candidates` best boss words among `ids`, best first (ties keep the order of `ids`). */
function rankBoss(ids: readonly string[], byId: ReadonlyMap<string, Word>, candidates: number): Word[] {
  return ids
    .map((id) => byId.get(id)!)
    .sort((a, b) => bossScore(b) - bossScore(a))
    .slice(0, Math.max(1, candidates));
}

/**
 * Draws a boss-round word: one of the hardest/longest words still in the bag,
 * picked at random from the top few so bosses are not predictable.
 */
export function drawBoss(
  bag: BagState,
  pool: readonly Word[],
  rng: Rng,
  candidates = BOSS_CANDIDATES,
): { id: string; bag: BagState } {
  if (!pool.length) throw new Error('Cannot draw from an empty pool');
  const byId = new Map(pool.map((w) => [w.id, w]));
  const remaining = usable(bag, [...byId.keys()], rng);
  const chosen = pick(rankBoss(remaining, byId, candidates), rng).id;
  return { id: chosen, bag: { remaining: remaining.filter((id) => id !== chosen), last: chosen } };
}

export interface AdventureDrawOptions {
  /** A boss round: the word comes from the top `candidates` by `bossScore` and `weights` is not used. */
  boss: boolean;
  candidates?: number;
  /** The tier weights for this level (`tierWeights` in `adventure.ts`). */
  weights: TierWeights;
  /** The previous word's category, which is not drawn again while another category has an unused word. */
  avoid?: CategoryId;
}

/**
 * Draws the next Adventure word. Nothing repeats while any unused word is left, and the bag refills only
 * when it is empty; a refill never starts with the word just played when another is available (as in
 * `drawScheduled`). Then, in this order:
 * 1. The category rule: while any unused word is from another category, `avoid`'s category is skipped.
 *    This outranks the tier and applies to boss words. When only that category is left, it is drawn from.
 * 2. A boss word is a random pick from the top `candidates` of what is left, by `bossScore`.
 * 3. Any other word takes one `pickTier(weights)` and the first unused word of that tier, or of the nearest
 *    tier that has one (a tie goes to the easier tier). The bag is a uniform shuffle, so that is a uniformly
 *    random unused word of the tier.
 * The rng is used once per word (after any refill shuffle). Keep `drawWord` in scripts/simulate/rules.ts in step.
 */
export function drawAdventure(
  bag: BagState,
  pool: readonly Word[],
  rng: Rng,
  { boss, candidates = BOSS_CANDIDATES, weights, avoid }: AdventureDrawOptions,
): { id: string; bag: BagState } {
  if (!pool.length) throw new Error('Cannot draw from an empty pool');
  const byId = new Map(pool.map((w) => [w.id, w]));
  const remaining = usable(bag, [...byId.keys()], rng);
  const refilled = !bag.remaining.some((id) => byId.has(id));
  let eligible = refilled && remaining.length > 1 ? remaining.filter((id) => id !== bag.last) : remaining;
  if (avoid) {
    const elsewhere = eligible.filter((id) => byId.get(id)!.category !== avoid);
    if (elsewhere.length) eligible = elsewhere;
  }
  let chosen: string | undefined;
  if (boss) {
    chosen = pick(rankBoss(eligible, byId, candidates), rng).id;
  } else {
    const target = pickTier(weights, rng);
    for (const t of nearestTiers(target)) {
      chosen = eligible.find((id) => byId.get(id)!.difficulty === t);
      if (chosen !== undefined) break;
    }
  }
  if (chosen === undefined) throw new Error('No word of any tier is left to draw');
  return { id: chosen, bag: { remaining: remaining.filter((id) => id !== chosen), last: chosen } };
}
