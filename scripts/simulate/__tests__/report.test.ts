import { poolFor } from '@/data/words';
import { defaultGameConfig, type GameConfigOverride } from '@/game/gameConfig';
import { CLASSIC_RULES, ADVENTURE_RULES } from '@/game/config';
import { EXTRA_CLUE, REMOVE, REVEAL, UNDO } from '@/game/powerUps';
import { adventureRules } from '@/game/runSnapshot';
import type { CategoryId, Difficulty } from '@/game/types';

import { runCli, USAGE, type Io } from '../cli';
import { letterOrder, POLICIES, presetPlayer, scriptedPlayer, type Player, type Policy } from '../players';
import { BANNER, compare, deepestClub, metrics, renderCompare, renderJson, renderText, summarize, type ReportContext, type Summary } from '../report';
import { bindRules, loadConfig, makePool } from '../rules';
import { simulateBatch, type BatchResult, type RunRecord } from '../simulate';

const WORDS = poolFor('filmy', 'easy');
const POOL = makePool(WORDS);
const CTX: ReportContext = { gitSha: 'test-sha', configSource: null, capSource: 'default' };

function rulesFor(override: GameConfigOverride = {}) {
  const loaded = loadConfig(override);
  if (!loaded.ok) throw new Error(loaded.errors.join('; '));
  return bindRules(loaded.config);
}

interface Setup {
  config?: GameConfigOverride;
  player?: Player;
  policy?: Policy;
  difficulty?: 'easy' | 'medium' | 'hard';
  runs?: number;
  cap?: number;
}

function batch(s: Setup = {}): BatchResult {
  const difficulty = s.difficulty ?? 'easy';
  return simulateBatch({
    rules: rulesFor(s.config),
    theme: 'filmy',
    difficulty,
    runs: s.runs ?? 20,
    seed: 7,
    cap: s.cap ?? 30,
    bags: 'carry',
    player: s.player ?? scriptedPlayer('perfect'),
    policy: s.policy ?? POLICIES.none,
    pool: difficulty === 'easy' ? POOL : makePool(poolFor('filmy', difficulty)),
  });
}

const sum = (s?: Setup, ctx: ReportContext = CTX): Summary => summarize(batch(s), ctx);
const metric = (s: Summary, key: string) => metrics(s).find((m) => m.key === key)?.value;

describe('summarize, checked against hand-computed values', () => {
  const rec = (over: Partial<RunRecord>): RunRecord => ({
    runIndex: 0,
    outcome: 'lost',
    hits: 0,
    words: 0,
    wordIds: [],
    tiers: [],
    categories: [],
    levels: [],
    clubs: 0,
    misses: [],
    bosses: [],
    uses: [],
    earned: [0, 0, 0, 0],
    repeats: 0,
    refund: { given: 0, wasted: 0 },
    refilled: 0,
    ...over,
  });
  const boss = (club: number, won: boolean, livesLeft: number, stock: number[], bagSize: number) => ({ club, wordIndex: 0, livesLeft, stock, won, bagSize });
  const use = (slot: 0 | 1 | 2 | 3, interval: number, removed?: number) => ({ slot, wordIndex: 0, interval, boss: false, livesBefore: 3, ...(removed === undefined ? {} : { removed }) });

  const records: RunRecord[] = [
    rec({ runIndex: 0, outcome: 'lost', hits: 4, words: 5, clubs: 0, misses: [9] }),
    rec({
      runIndex: 1,
      outcome: 'lost',
      hits: 12,
      words: 13,
      clubs: 1,
      misses: [3, 9],
      bosses: [boss(0, true, 5, [2, 1, 1, 1], 15)],
      uses: [use(UNDO, 1), use(UNDO, 1), use(REMOVE, 1, 3), use(REMOVE, 1, 1)],
      earned: [1, 0, 0, 0],
    }),
    rec({
      runIndex: 2,
      outcome: 'capped',
      hits: 25,
      words: 25,
      clubs: 2,
      misses: [1, 2, 0],
      bosses: [boss(0, true, 7, [2, 1, 0, 1], 2), boss(1, true, 6, [3, 0, 0, 1], 15)],
      repeats: 2,
      earned: [2, 0, 0, 0],
    }),
    rec({ runIndex: 3, outcome: 'capped', hits: 14, words: 14, clubs: 1, misses: [0, 4], bosses: [boss(0, true, 9, [2, 1, 1, 1], 3)], earned: [1, 0, 0, 0] }),
    rec({
      runIndex: 4,
      outcome: 'lost',
      hits: 19,
      words: 20,
      clubs: 1,
      misses: [2, 8],
      bosses: [boss(0, true, 4, [2, 1, 1, 1], 7), boss(1, false, 1, [3, 0, 0, 0], 9)],
      repeats: 1,
      uses: [use(REVEAL, 1), use(UNDO, 0), use(EXTRA_CLUE, 0)],
      earned: [1, 0, 0, 0],
    }),
  ];
  const result: BatchResult = { options: { ...batch().options, runs: 5 }, records };
  const s = summarize(result, CTX);

  it('reports outcomes, hit percentiles (nearest rank) and words at loss', () => {
    expect(s.outcomes).toEqual({ lost: 3, capped: 2 });
    expect(s.hits).toEqual({ p10: 4, p50: 14, p90: 25 });
    expect(s.wordsAtLoss).toEqual({ p10: 5, p50: 13, p90: 20 });
  });

  it('counts runs at risk, reached, lost and censored per club, with survival leaving censored runs out', () => {
    expect(s.clubs.map((c) => [c.atRisk, c.reached, c.lost, c.censored])).toEqual([
      [5, 4, 1, 0],
      [4, 1, 2, 1],
      [1, 0, 0, 1],
    ]);
    expect(s.clubs.map((c) => c.reachedPct)).toEqual([0.8, 0.2, 0]);
    expect(s.clubs.map((c) => c.survival)).toEqual([0.8, 0.333333, null]);
    expect(s.clubs.map((c) => [c.crore, c.hits])).toEqual([[50, 10], [100, 20], [200, 35]]);
  });

  it('counts boss attempts, wins and losses per club', () => {
    expect(s.clubs.map((c) => [c.bossAttempts, c.bossWins, c.bossLosses])).toEqual([[4, 4, 0], [2, 1, 1], [0, 0, 0]]);
  });

  it('sums misses and undos per interval', () => {
    expect(s.clubs.map((c) => c.misses)).toEqual([9 + 3 + 1 + 0 + 2, 9 + 2 + 4 + 8, 0]);
    expect(s.clubs.map((c) => c.missesPerRun)).toEqual([3, 5.75, 0]);
    expect(s.clubs.map((c) => c.undos)).toEqual([1, 2, 0]);
  });

  it('averages lives left and power-up stock when each boss starts', () => {
    expect(s.clubs[0].livesAtBoss).toBe((5 + 7 + 9 + 4) / 4);
    expect(s.clubs[0].stockAtBoss).toEqual([2, 1, 0.75, 1]);
    expect(s.clubs[1].livesAtBoss).toBe(3.5);
    expect(s.clubs[1].stockAtBoss).toEqual([3, 0, 0, 0.5]);
    expect(s.clubs[2].livesAtBoss).toBeNull();
  });

  it('counts power-ups earned (boss wins times the reward) and used, per run', () => {
    expect(s.powerUps.earnedPerRun).toEqual([1, 0, 0, 0]); // 5 gained / 5 runs
    expect(s.powerUps.usedTotal).toEqual([1, 1, 3, 2]);
    expect(s.powerUps.usedPerRun).toEqual([0.2, 0.2, 0.6, 0.4]);
  });

  it('reports repeats, the letters actually removed, and boss draws from a small bag', () => {
    expect(s.repeats).toEqual({ mean: 0.6, max: 2 });
    expect(s.remove).toEqual({ uses: 2, avgRemoved: 2, shareShort: 0.5, asked: 3 });
    // Boss bags of 15, 2, 15, 3, 7, 9: bossCandidates is 3, so the bags of 2 and 3 count.
    expect(s.boss.draws).toBe(6);
    expect(s.boss.shareSmallBag).toBeCloseTo(2 / 6, 5);
  });
});

describe('power-ups earned are measured from stock, net of uses', () => {
  it('counts the reward on the slot it goes to, even while the policy spends that slot', () => {
    const setup: Setup = { cap: 25, runs: 5, config: { milestoneReward: { slot: 1, amount: 2 } } };
    expect(sum(setup).powerUps.earnedPerRun).toEqual([0, 4, 0, 0]);
    // Greedy spends the Extra Clue stock on every word; earned must not shrink by what was spent.
    const greedy = sum({ ...setup, policy: POLICIES.greedy });
    expect(greedy.powerUps.usedPerRun[1]).toBeGreaterThan(0);
    expect(greedy.powerUps.earnedPerRun).toEqual([0, 4, 0, 0]);
  });

  it('is zero when nothing is rewarded', () => {
    expect(sum({ cap: 25, runs: 5, config: { milestoneReward: { amount: 0 } } }).powerUps.earnedPerRun).toEqual([0, 0, 0, 0]);
  });
});

describe('healing, where runs end and words seen the run before', () => {
  // Cap 25: words 10 and 20 are boss rounds, so 23 solves are followed by the refund.
  it('splits the refund into lives given back and lives lost at full, and counts boss refills', () => {
    const { records } = batch({ player: scriptedPlayer('oneMiss'), cap: 25, runs: 1 });
    // One miss a word: the refund of 2 gives back 1 and loses 1. Each boss win restores 1.
    expect(records[0].refund).toEqual({ given: 23, wasted: 23 });
    expect(records[0].refilled).toBe(2);

    const s = sum({ player: scriptedPlayer('oneMiss'), cap: 25, runs: 4 });
    expect(s.healing).toEqual({ refundPerRun: 23, wastedPerRun: 23, wastedShare: 0.5, bossWinsPerRun: 2, refilledPerRun: 2 });
  });

  it('counts the whole refund as wasted for a player who never misses, and nothing with no refund', () => {
    expect(sum({ cap: 25 }).healing).toMatchObject({ refundPerRun: 0, wastedPerRun: 46, wastedShare: 1, refilledPerRun: 0 });
    expect(sum({ cap: 25, config: { livesBackOnSolve: 0 } }).healing).toMatchObject({ wastedPerRun: 0, wastedShare: null });
  });

  it('puts each lost run in the band of the level it was lost on', () => {
    // One miss a word with no refund on 9 lives: 8 words are solved and the run is lost on level 9.
    const s = sum({ player: scriptedPlayer('oneMiss'), cap: 25, config: { livesBackOnSolve: 0 } });
    expect(s.endings.map((e) => [e.band, e.lost])).toEqual([['1-5', 0], ['6-10', 20], ['11-20', 0], ['21-35', 0], ['36-55', 0], ['56+', 0]]);
    expect(s.endings[1].share).toBe(1);
    // Runs still alive at the cap are in no band.
    expect(sum({ cap: 25 }).endings.every((e) => e.lost === 0)).toBe(true);
  });

  it('reports the share of words the run before also drew', () => {
    const result = batch({ runs: 3, cap: 2 });
    result.records.forEach((r, i) => (r.wordIds = [['a', 'b'], ['b', 'c'], ['b', 'c']][i]));
    // Run 2 repeats 1 of its 2 words, run 3 both: 3 of 4.
    expect(summarize(result, CTX).seenInPreviousRun).toBe(0.75);
    expect(sum({ runs: 1 }).seenInPreviousRun).toBeNull();
  });

  it('prints the new figures and compares them', () => {
    const s = sum({ player: scriptedPlayer('oneMiss'), cap: 25 });
    const text = renderText(s);
    expect(text).toContain('Where runs end');
    expect(text).toContain('won back by solves: 23.00   wasted at full lives: 23.00 (50.0%)');
    expect(text).toContain('Words also drawn in the previous run:');
    expect(metric(s, 'healing.wastedShare')).toBe(0.5);
    expect(metric(s, 'end.6-10')).toBe(0);
  });
});

describe('lost, capped and sampling', () => {
  it('a player who never misses is all capped and none lost', () => {
    const s = sum({ cap: 25 });
    expect(s.outcomes).toEqual({ lost: 0, capped: 20 });
    expect(s.wordsAtLoss).toEqual({ p10: null, p50: null, p90: null });
    expect(s.clubs.at(-1)!.censored).toBe(20);
    expect(s.clubs.every((c) => c.survival === null || c.survival === 1)).toBe(true);
  });

  it('a player who always misses once is all lost and none capped when no lives are won back', () => {
    const s = sum({ player: scriptedPlayer('oneMiss'), cap: 25, config: { livesBackOnSolve: 0 } });
    expect(s.outcomes).toEqual({ lost: 20, capped: 0 });
    expect(s.clubs).toHaveLength(1);
    expect(s.clubs[0].survival).toBe(0);
    expect(s.wordsAtLoss.p50).toBe(9);
  });

  it('text and JSON keep the two outcomes apart', () => {
    const text = renderText(sum({ cap: 25 }));
    expect(text).toContain('lost: 0');
    expect(text).toContain('capped: 20');
    expect(text).toContain('censored');
  });
});

describe('header', () => {
  const s = sum({ config: { lives: { easy: 7 } }, policy: POLICIES.greedy, player: presetPlayer('skilled', letterOrder(WORDS)) }, { ...CTX, configSource: 'proposed.json' });
  const text = renderText(s);
  const json = JSON.parse(renderJson(s));

  it('has every required field in the text', () => {
    for (const expected of [
      BANNER,
      'Player model: skilled',
      '0.6',
      'clueBonus 0.15',
      'letter order: ',
      'Power-up policy: greedy',
      'Undo whenever it can be used',
      'Theme: filmy',
      'Difficulty: easy',
      'Bags: carry',
      'Word cap: 30 (default)',
      'Runs: 20',
      'Seed: 7',
      'Git: test-sha',
      'Config: proposed.json (fnv1a ',
      `Pool: ${WORDS.length} words (${WORDS.length} draft; drafts included)`,
    ]) {
      expect(text).toContain(expected);
    }
  });

  it('has every required field in the JSON', () => {
    const h = json.header;
    expect(h.banner).toBe(BANNER);
    expect(h).toMatchObject({ theme: 'filmy', difficulty: 'easy', bags: 'carry', cap: 30, capSource: 'default', runs: 20, seed: 7, gitSha: 'test-sha' });
    expect(h.player.name).toBe('skilled');
    expect(h.player.lines.join(' ')).toContain('clueBonus 0.15');
    expect(h.policy.name).toBe('greedy');
    expect(h.policy.triggers).toHaveLength(3);
    expect(h.config).toMatch(/^proposed\.json \(fnv1a [0-9a-f]{8}\)$/);
    expect(h.pool).toEqual({ size: WORDS.length, drafts: WORDS.length, includeDrafts: true });
  });

  it('lists what a proposed config changes, and carries the full validated config', () => {
    const changed = sum({ config: { lives: { easy: 8 }, bossCandidates: 1, ladder: [{ crore: 50, hits: 5 }, { crore: 100, hits: 12 }] } }, { ...CTX, configSource: 'p.json' });
    expect(changed.header.configChanges).toEqual(['lives.easy=8', 'ladder=[{"crore":50,"hits":5},{"crore":100,"hits":12}]', 'bossCandidates=1']);
    expect(renderText(changed)).toContain('Config changes: lives.easy=8, ladder=[{"crore":50,"hits":5},{"crore":100,"hits":12}], bossCandidates=1');
    const values = JSON.parse(renderJson(changed)).header.configValues;
    expect(values.lives).toEqual({ easy: 8, medium: 7, hard: 5 });
    expect(values.bossCandidates).toBe(1);
    expect(values.startPowerUps).toEqual([2, 1, 1, 1]);
    expect(sum().header.configChanges).toEqual([]);
    expect(renderText(sum())).toContain('Config changes: none');
  });

  it('calls the live rules "current" and hashes a file config by its content', () => {
    expect(sum().header.config).toBe('current');
    const a = sum({ config: { lives: { easy: 7 } } }, { ...CTX, configSource: 'x.json' }).header.config;
    const b = sum({ config: { lives: { easy: 6 } } }, { ...CTX, configSource: 'x.json' }).header.config;
    expect(a).not.toBe(b);
  });
});

describe('flags', () => {
  it('flags lives that break the lives-sign sum, and still runs', () => {
    const s = sum({ difficulty: 'medium', config: { lives: { medium: 8 }, livesBackOnSolve: 0 }, player: scriptedPlayer('oneMiss') });
    expect(s.header.flags.join('\n')).toContain('needs a lives-sign (locked) change to ship');
    expect(s.outcomes.lost).toBe(20);
    expect(renderText(s)).toContain('FLAG: lives.medium 8 + locked 2');
  });

  it('does not flag the defaults', () => {
    for (const difficulty of ['easy', 'medium', 'hard'] as const) expect(sum({ difficulty, runs: 2 }).header.flags).toEqual([]);
  });

  it('notes a saturated removeWrongCount and reports the letters actually removed', () => {
    const s = sum({
      config: { removeWrongCount: 25, startPowerUps: [0, 0, 0, 30], livesBackOnSolve: 0 },
      policy: POLICIES.greedy,
      player: scriptedPlayer('oneMiss'),
      difficulty: 'medium',
      runs: 20,
      cap: 20,
    });
    expect(s.header.flags.join('\n')).toContain('removeWrongCount 25');
    expect(s.header.flags.join('\n')).toContain('saturated: has no further effect');
    expect(s.remove.asked).toBe(25);
    expect(s.remove.uses).toBeGreaterThan(0);
    expect(s.remove.avgRemoved).toBeLessThan(25);
    expect(s.remove.shareShort).toBe(1);
  });

  it('notes a bossCandidates that covers the whole bag', () => {
    expect(sum({ config: { bossCandidates: 99 } }).header.flags.join('\n')).toContain('bossCandidates 99');
    expect(sum({ config: { bossCandidates: WORDS.length } }).header.flags.join('\n')).toContain('saturated: has no further effect');
    expect(sum({ config: { bossCandidates: WORDS.length - 1 } }).header.flags).toEqual([]);
  });
});

describe('every whitelisted setting changes the output', () => {
  const asJson = (s: Summary) => JSON.stringify(s);
  const current = (setup: Setup) => sum({ ...setup });
  const proposed = (setup: Setup, config: GameConfigOverride) => sum({ ...setup, config });

  it('lives', () => {
    const setup = { player: scriptedPlayer('oneMiss') };
    const nine = proposed(setup, { livesBackOnSolve: 0 });
    const five = proposed(setup, { lives: { easy: 5 }, livesBackOnSolve: 0 });
    expect(asJson(five)).not.toBe(asJson(nine));
    expect(five.wordsAtLoss.p50).toBe(5);
    expect(nine.wordsAtLoss.p50).toBe(9);
  });

  it('livesBackOnSolve', () => {
    const setup = { player: scriptedPlayer('oneMiss') };
    const none = proposed(setup, { livesBackOnSolve: 0 });
    expect(asJson(none)).not.toBe(asJson(current(setup)));
    expect(none.header.configChanges).toEqual(['livesBackOnSolve=0']);
    expect(current(setup).outcomes.lost).toBe(0);
    expect(none.outcomes.lost).toBe(20);
  });

  it('ladder', () => {
    const setup = { cap: 8, runs: 5 };
    const p = proposed(setup, { ladder: [{ crore: 20, hits: 3 }, { crore: 40, hits: 6 }] });
    expect(asJson(p)).not.toBe(asJson(current(setup)));
    expect(p.clubs.slice(0, 2).map((c) => [c.crore, c.hits])).toEqual([[20, 3], [40, 6]]);
    expect(p.clubs[0].hits).toBe(3);
    expect(current(setup).clubs[0].hits).toBe(10);
  });

  it('ladderExtension', () => {
    const setup = { cap: 125, runs: 3 };
    const p = proposed(setup, { ladderExtension: { gapGrowth: 0 } });
    expect(asJson(p)).not.toBe(asJson(current(setup)));
    expect(metric(current(setup), 'club5.reachedPct')).toBe(1);
    expect(current(setup).clubs[5].hits).toBe(110);
    expect(p.clubs[5].hits).toBe(105);
  });

  it('startPowerUps', () => {
    const setup = { player: scriptedPlayer('oneMiss'), policy: POLICIES.greedy };
    const p = proposed(setup, { startPowerUps: [0, 0, 0, 0] });
    expect(asJson(p)).not.toBe(asJson(current(setup)));
    expect(p.powerUps.usedTotal).toEqual([0, 0, 0, 0]);
    expect(current(setup).powerUps.usedTotal.some((n) => n > 0)).toBe(true);
  });

  it('milestoneReward', () => {
    const setup = { cap: 25, runs: 5 };
    const p = proposed(setup, { milestoneReward: { amount: 0 } });
    expect(asJson(p)).not.toBe(asJson(current(setup)));
    expect(current(setup).clubs[1].stockAtBoss[0]).toBe(3);
    expect(p.clubs[1].stockAtBoss[0]).toBe(2);
    expect(p.powerUps.earnedPerRun[0]).toBe(0);
    expect(current(setup).powerUps.earnedPerRun[0]).toBe(2);
  });

  it('removeWrongCount', () => {
    const setup = { difficulty: 'hard' as const, runs: 200, cap: 40, player: presetPlayer('casual', letterOrder(poolFor('filmy', 'hard'))), policy: POLICIES.greedy };
    const base = current(setup);
    const p = proposed(setup, { removeWrongCount: 1 });
    expect(asJson(p)).not.toBe(asJson(base));
    expect(base.remove.uses).toBeGreaterThan(0);
    expect(base.remove.avgRemoved).toBe(3);
    expect(p.remove.avgRemoved).toBe(1);
  });

  it('bossCandidates', () => {
    const setup = { runs: 40, cap: 11 };
    const bossWords = (b: BatchResult) => new Set(b.records.map((r) => r.wordIds[9]));
    const base = batch(setup);
    const one = batch({ ...setup, config: { bossCandidates: 1 } });
    expect(bossWords(one).size).toBeLessThan(bossWords(base).size);
    expect(asJson(summarize(one, CTX))).not.toBe(asJson(summarize(base, CTX)));
  });
});

describe('determinism and comparison', () => {
  it('prints identical text and JSON for identical inputs', () => {
    const setup: Setup = { policy: POLICIES.greedy, player: presetPlayer('casual', letterOrder(WORDS)), runs: 50, cap: 40 };
    const a = sum(setup);
    const b = sum(setup);
    expect(renderText(a)).toBe(renderText(b));
    expect(renderJson(a)).toBe(renderJson(b));
    expect(renderJson(a)).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
  });

  it('current against current has zero deltas', () => {
    const c = compare(sum(), sum());
    expect(JSON.stringify(c.a)).toBe(JSON.stringify(c.b));
    expect(c.deltas.every((d) => d.delta === 0 || d.delta === null)).toBe(true);
    expect(c.deltas.some((d) => d.delta === 0)).toBe(true);
  });

  it('matches clubs by ladder position and shows each side, with a delta column', () => {
    const c = compare(sum({ cap: 15 }), sum({ cap: 15, config: { ladder: [{ crore: 50, hits: 5 }, { crore: 100, hits: 12 }] } }));
    const text = renderCompare(c);
    expect(text).toContain('50 Cr @ 10 hits');
    expect(text).toContain('50 Cr @ 5 hits');
    expect(text).toContain('delta (B - A)');
    const row = c.deltas.find((d) => d.key === 'club0.reachedPct')!;
    expect(row).toMatchObject({ a: 1, b: 1, delta: 0 });
    const other = c.deltas.find((d) => d.key === 'club1.reachedPct')!;
    expect(other.a).toBe(0);
    expect(other.b).toBe(1);
    expect(other.delta).toBe(1);
  });

  it('shows both sides to the same club depth, so a club one side never reaches reads 0.0%', () => {
    const shallow = batch({ cap: 8, runs: 5 });
    const deep = batch({ cap: 8, runs: 5, config: { ladder: [{ crore: 50, hits: 3 }, { crore: 100, hits: 6 }] } });
    const depth = Math.max(deepestClub(shallow), deepestClub(deep));
    expect(depth).toBe(2);
    const c = compare(summarize(shallow, { ...CTX, clubDepth: depth }), summarize(deep, { ...CTX, clubDepth: depth }));
    expect(c.a.clubs).toHaveLength(3);
    expect(c.b.clubs).toHaveLength(3);
    const reach = c.deltas.find((d) => d.key === 'club1.reachedPct')!;
    expect(reach).toMatchObject({ a: 0, b: 1, delta: 1 });
    const text = renderCompare(c);
    expect(text).toContain('0.0%');
    // Club rows come before the power-up rows.
    expect(c.deltas.findIndex((d) => d.key === 'club2.reachedPct')).toBeLessThan(c.deltas.findIndex((d) => d.key === 'earned0'));
  });

  it('shows the sensitivity of a result to the assumed player and policy', () => {
    const order = letterOrder(WORDS);
    // Without lives won back, so both players reach their limit before the word cap.
    const noRefund = { livesBackOnSolve: 0 };
    const casual = sum({ player: presetPlayer('casual', order), policy: POLICIES.greedy, runs: 100, cap: 30, config: noRefund });
    const skilled = sum({ player: presetPlayer('skilled', order), policy: POLICIES.none, runs: 100, cap: 30, config: noRefund });
    expect(renderText(casual)).toContain('Player model: casual');
    expect(renderText(skilled)).toContain('Player model: skilled');
    expect(renderText(skilled)).toContain('Power-up policy: none');
    expect(casual.header.banner).toBe(BANNER);
    expect(skilled.header.banner).toBe(BANNER);
    expect(skilled.hits.p50!).toBeGreaterThan(casual.hits.p50!);
  });
});

describe('presets', () => {
  it('skilled reaches at least as many hits as casual on every difficulty (same seed, greedy)', () => {
    for (const difficulty of ['easy', 'medium', 'hard'] as const) {
      const order = letterOrder(poolFor('filmy', difficulty));
      const run = (name: 'casual' | 'skilled') => sum({ difficulty, runs: 200, cap: 60, policy: POLICIES.greedy, player: presetPlayer(name, order) });
      expect(run('skilled').hits.p50!).toBeGreaterThanOrEqual(run('casual').hits.p50!);
    }
  });
});

describe('Classic summary, checked against hand-computed values', () => {
  const E: Difficulty = 'easy';
  const M: Difficulty = 'medium';
  const H: Difficulty = 'hard';
  const levelsTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
  const rec = (tiers: Difficulty[], bossAt: number[] = []): RunRecord => ({
    runIndex: 0,
    outcome: 'lost',
    hits: tiers.length - 1,
    words: tiers.length,
    wordIds: [],
    tiers,
    categories: [],
    levels: levelsTo(tiers.length),
    clubs: 0,
    misses: [],
    bosses: bossAt.map((wordIndex) => ({ club: 0, wordIndex, livesLeft: 5, stock: [], won: true, bagSize: 9 })),
    uses: [],
    earned: [0, 0, 0, 0],
    repeats: 0,
    refund: { given: 0, wasted: 0 },
    refilled: 0,
  });
  const records: RunRecord[] = [
    // Run A: levels 1-10 easy, 11-13 medium, then a hard word at level 14.
    rec([...Array(10).fill(E), M, M, M, H]),
    // Run B: a medium word at level 2 and a hard word at level 5 are off the schedule (the easy words at levels 11-12 are too, but past level 10).
    rec([E, M, E, E, H, E, E, E, E, E, E, E]),
    // Run C reaches level 22: the hard word at level 4 is a boss (index 3), so it is not off the schedule.
    rec([E, E, E, H, E, E, E, E, E, E, ...Array(10).fill(M), H, E], [3]),
  ];
  const result: BatchResult = {
    options: { ...batch().options, runs: 3, difficulty: 'medium', schedule: CLASSIC_RULES.schedule },
    records,
  };
  const s = summarize(result, CTX);

  it('counts the words drawn from each tier by level band', () => {
    expect(s.classic!.bands.map((b) => [b.band, b.draws, b.counts])).toEqual([
      ['1-10', 30, { easy: 27, medium: 1, hard: 2 }],
      ['11-20', 16, { easy: 2, medium: 13, hard: 1 }],
      ['21+', 2, { easy: 1, medium: 0, hard: 1 }],
    ]);
  });

  it('gives each band its shares of the draws, and null for a band nobody reached', () => {
    expect(s.classic!.bands[0].shares).toEqual({ easy: 0.9, medium: 0.033333, hard: 0.066667 });
    const none = summarize({ ...result, records: [rec([E, E])] }, CTX).classic!.bands[2];
    expect(none).toEqual({ band: '21+', draws: 0, counts: { easy: 0, medium: 0, hard: 0 }, shares: { easy: null, medium: null, hard: null } });
  });

  it('counts off-schedule draws in levels 1-10 only, leaving boss words out', () => {
    // Run B: level 2 medium and level 5 hard. Run C: the hard word at level 4 is a boss, so 9 of its 10 count. Run A: none.
    expect(s.classic!.offSchedule).toEqual({ draws: 2, of: 29, share: 0.068966, runs: 1 });
  });

  it('shows the header as classic and adds the band metrics', () => {
    expect(s.header.difficulty).toBe('classic');
    const keys = metrics(s).map((m) => m.key);
    expect(keys).toContain('classic.1-10.easy');
    expect(keys).toContain('classic.offSchedule');
    expect(metrics(s).find((m) => m.key === 'classic.offSchedule')!.value).toBe(0.068966);
  });

  it('prints the band table and off-schedule line in text and the same numbers in JSON', () => {
    const text = renderText(s);
    expect(text).toContain('Classic tier mix by level band');
    expect(text).toMatch(/1-10\s+30\s+90\.0%\s+3\.3%\s+6\.7%/);
    expect(text).toContain('Levels 1-10 off the schedule: 2 of 29 draws (6.9%), in 1 runs');
    expect(text).toContain('Difficulty: classic');
    expect(JSON.parse(renderJson(s)).classic.offSchedule).toEqual({ draws: 2, of: 29, share: 0.068966, runs: 1 });
  });

  it('adds nothing for Easy, Medium and Hard', () => {
    const plain = sum({ difficulty: 'medium', runs: 3, cap: 10 });
    expect('classic' in plain).toBe(false);
    expect(renderText(plain)).not.toContain('Classic');
    expect(renderJson(plain)).not.toContain('"classic"');
    expect(metrics(plain).some((m) => m.key.startsWith('classic'))).toBe(false);
  });
});

describe('Adventure summary, checked against hand-computed values', () => {
  const draw = adventureRules(undefined, false).draw;
  if (draw.kind !== 'adventure' || draw.after.kind !== 'schedule') throw new Error('not a scheduled Adventure rule');
  const steps = draw.after.steps;
  const [F, K, S, C, T]: CategoryId[] = ['filmy', 'khana', 'safar', 'cricket', 'tyohar'];
  const rec = (categories: CategoryId[]): RunRecord => ({
    runIndex: 0,
    outcome: 'lost',
    hits: categories.length - 1,
    words: categories.length,
    wordIds: [],
    tiers: categories.map(() => 'easy'),
    categories,
    levels: categories.map((_, i) => i + 1),
    clubs: 0,
    misses: [],
    bosses: [],
    uses: [],
    earned: [0, 0, 0, 0],
    repeats: 0,
    refund: { given: 0, wasted: 0 },
    refilled: 0,
  });
  // Run A repeats filmy once (1 of its 4 follow-on words) and uses 3 categories; B uses 5 and never repeats; C has one word; D uses 2.
  // B's last two words are put at levels 10 and 11, either side of the first band's end.
  const result: BatchResult = {
    options: { ...batch().options, runs: 4, theme: 'adventure', difficulty: 'medium', adventure: draw },
    records: [rec([F, F, K, S, K]), { ...rec([F, K, S, C, T, F]), levels: [1, 2, 3, 4, 10, 11] }, rec([F]), rec([F, K])],
  };
  const s = summarize(result, CTX);

  it('counts back-to-back category draws against the words that follow another, and the runs they fall in', () => {
    expect(s.adventure!.backToBack).toEqual({ draws: 1, of: 10, share: 0.1, runs: 1 });
  });

  it('gives the mean and median of the categories each run drew from', () => {
    expect(s.adventure!.categoriesPerRun).toEqual({ mean: 2.75, median: 2 });
  });

  it('puts the tier mix by level band next to them', () => {
    expect(s.adventure!.bands.map((b) => [b.band, b.draws])).toEqual([['1-10', 13], ['11-20', 1], ['21+', 0]]);
  });

  it('counts coverage by words 10 and 20 among the runs that drew that many', () => {
    const tens = (last: CategoryId) => [F, K, S, C, F, K, S, C, F, last];
    const covered = summarize(
      { ...result, records: [rec(tens(T)), rec(tens(K)), rec([...tens(T), ...tens(T)]), rec([...tens(T), ...tens(K)]), rec([F, K, S, C, T])] },
      CTX,
    );
    expect(covered.adventure!.coverage).toEqual([
      { each: 1, by: 10, runs: 4, met: 3, share: 0.75 },
      { each: 2, by: 20, runs: 2, met: 1, share: 0.5 },
    ]);
    expect(metric(covered, 'adventure.coverage10')).toBe(0.75);
    expect(metric(covered, 'adventure.coverage20')).toBe(0.5);
    expect(renderText(covered)).toContain('Every category 2+ times in the first 20 words: 50.0% of the 2 runs that got there');
  });

  it('averages the run score over the words of each band, under fixed bands', () => {
    const scored = summarize(
      { ...result, records: [{ ...rec([F, K]), scores: [0.5, 0.7] }, { ...rec([F, K, S]), levels: [10, 11, 21], scores: [0.9, 0.4, 0.2] }] },
      CTX,
    );
    expect(scored.adventure!.bands.map((b) => [b.band, b.score])).toEqual([['1-10', 0.7], ['11-20', 0.4], ['21+', 0.2]]);
    expect(metric(scored, 'adventure.11-20.score')).toBe(0.4);
    expect(renderText(scored)).toMatch(/levels\s+draws\s+easy\s+medium\s+hard\s+score/);
    expect(renderText(scored)).toMatch(/11-20\s+1\s+100\.0%\s+0\.0%\s+0\.0%\s+0\.40/);
  });

  it('gives each category its share of the words, overall and in levels 1-10', () => {
    const [all, early] = s.adventure!.categoryMix;
    // 14 words: filmy 6, khana 4, safar 2, cricket 1, tyohar 1. Only run B's sixth word (filmy) is past level 10.
    expect(all).toEqual({ band: 'all', draws: 14, shares: { filmy: 0.428571, khana: 0.285714, safar: 0.142857, cricket: 0.071429, tyohar: 0.071429 } });
    expect(early).toEqual({ band: '1-10', draws: 13, shares: { filmy: 0.384615, khana: 0.307692, safar: 0.153846, cricket: 0.076923, tyohar: 0.076923 } });
    expect(metric(s, 'adventure.1-10.filmy')).toBe(0.384615);
    expect(renderText(s)).toContain('Adventure category mix');
  });

  it('reads "Theme: all (Adventure)" and records the calibration and schedule', () => {
    expect(s.header.theme).toBe('all (Adventure)');
    expect(s.header.difficulty).toBe('adventure');
    expect(s.header.adventure).toEqual({ rules: 'medium', calibration: draw.calibration, categories: draw.categories, schedule: steps, keep: draw.keep });
    expect(renderText(s)).toContain('Theme: all (Adventure)   Difficulty: adventure');
    expect(renderText(s)).toContain(
      'Adventure: plays medium rules; levels 1-10 draw by weight (easy 1, medium 0, hard 0), then schedule easy from level 1, medium from level 11, hard from level 21; keeps 20 word records; categories filmy 35, khana 15, safar 12, cricket 30, tyohar 8',
    );
  });

  it('prints the new rows in text, JSON and the metrics', () => {
    const text = renderText(s);
    expect(text).toContain('Adventure tier mix by level band');
    expect(text).toContain('Back-to-back category draws: 1 of 10 words (10.0%), in 1 runs');
    expect(text).toContain('Categories per run: mean 2.75, median 2');
    expect(JSON.parse(renderJson(s)).adventure.backToBack).toEqual({ draws: 1, of: 10, share: 0.1, runs: 1 });
    expect(metric(s, 'adventure.backToBack')).toBe(0.1);
    expect(metric(s, 'adventure.categories.median')).toBe(2);
  });

  it('adds nothing for the difficulties and Classic', () => {
    const plain = sum({ difficulty: 'medium', runs: 3, cap: 10 });
    expect('adventure' in plain).toBe(false);
    expect(renderText(plain)).not.toContain('Adventure');
    expect(renderJson(plain)).not.toContain('"adventure"');
    expect(metrics(plain).some((m) => m.key.startsWith('adventure'))).toBe(false);
  });
});

describe('runCli', () => {
  const files: Record<string, string> = {};
  const io = (): Io & { stdout: string; stderr: string } => {
    const state = { stdout: '', stderr: '' };
    return {
      get stdout() {
        return state.stdout;
      },
      get stderr() {
        return state.stderr;
      },
      readFile(path: string) {
        if (!(path in files)) throw new Error(`ENOENT: no such file, open '${path}'`);
        return files[path];
      },
      gitInfo: () => ({ sha: 'test-sha', dirty: false }),
      out: (t: string) => void (state.stdout += t),
      err: (t: string) => void (state.stderr += t),
    };
  };
  const small = ['--runs', '20', '--seed', '7', '--cap', '15'];

  const run = (args: string[]) => {
    const i = io();
    const code = runCli(args, i);
    return { code, out: i.stdout, err: i.stderr };
  };

  it('prints a report and exits 0', () => {
    const r = run([...small, '--preset', 'casual', '--power-ups', 'greedy']);
    expect(r.code).toBe(0);
    expect(r.out).toContain(BANNER);
    expect(r.out).toContain('Git: test-sha');
    expect(r.out).toContain('Runs: 20');
    expect(r.err).toBe('');
  });

  it('adds +dirty to a changed tree and says unknown with no git', () => {
    const dirty: Io = { ...io(), gitInfo: () => ({ sha: 'abc1234', dirty: true }) };
    let out = '';
    runCli(small, { ...dirty, out: (t) => void (out += t) });
    expect(out).toContain('Git: abc1234+dirty');
    out = '';
    runCli(small, { ...dirty, gitInfo: () => null, out: (t) => void (out += t) });
    expect(out).toContain('Git: unknown');
  });

  it('prints JSON with --json', () => {
    const r = run([...small, '--json']);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out).header.runs).toBe(20);
  });

  it('simulates Classic with --difficulty classic, in text and JSON, for every category', () => {
    for (const theme of ['filmy', 'khana', 'safar', 'cricket', 'tyohar']) {
      const r = run([...small, '--theme', theme, '--difficulty', 'classic', '--json']);
      expect(r.code).toBe(0);
      const json = JSON.parse(r.out);
      expect(json.header).toMatchObject({ theme, difficulty: 'classic' });
      expect(json.classic.bands.map((b: { band: string }) => b.band)).toEqual(['1-10', '11-20', '21+']);
      expect(json.header.pool.size).toBe(poolFor(theme as 'filmy', 'easy', ['easy', 'medium', 'hard']).length);
    }
    const text = run([...small, '--difficulty', 'classic']);
    expect(text.out).toContain('Theme: filmy   Difficulty: classic');
    expect(text.out).toContain('Classic tier mix by level band');
    expect(run([...small, '--difficulty', 'medium']).out).not.toContain('Classic');
  });

  it('simulates Adventure over every category with a fresh bag, in text and JSON', () => {
    const r = run([...small, '--difficulty', 'adventure', '--json']);
    expect(r.code).toBe(0);
    const json = JSON.parse(r.out);
    expect(json.header).toMatchObject({ theme: 'all (Adventure)', difficulty: 'adventure', bags: 'reset' });
    expect(json.header.adventure).toMatchObject({ rules: 'medium', keep: ADVENTURE_RULES.byCategory.keep });
    expect(json.header.pool.size).toBe(poolFor('adventure', 'medium', ['easy', 'medium', 'hard']).length);
    expect(json.header.flags).toEqual([]);
    expect(json.adventure.bands.map((b: { band: string }) => b.band)).toEqual(['1-10', '11-20', '21+']);
    expect(json.adventure.backToBack.draws).toBe(0);
    const text = run([...small, '--difficulty', 'adventure']).out;
    expect(text).toContain('Theme: all (Adventure)   Difficulty: adventure');
    expect(text).toContain('Back-to-back category draws: 0 of');
    expect(text).toContain('Categories per run: mean');
    expect(run([...small, '--difficulty', 'adventure', '--power-ups', 'none', '--preset', 'skilled']).code).toBe(0);
    expect(run([...small, '--difficulty', 'adventure', '--compare', 'current', 'current']).code).toBe(0);
  });

  it('adds the category rule with --words category, and a weak category with --weak', () => {
    const args = [...small, '--difficulty', 'adventure', '--cap', '30', '--json'].filter((a, i) => !(i === 4 || i === 5));
    const json = (extra: string[]) => JSON.parse(run([...args, ...extra]).out);
    const category = json(['--words', 'category']);
    expect(category.header.adventure.byCategory).toEqual(expect.objectContaining({ minWords: 2, window: 3 }));
    expect(category.header.adventure.keep).toBe(60);
    expect(category.adventure.coverage[0].share).toBe(1);
    const adaptive = json(['--words', 'adaptive']);
    expect(adaptive.header.adventure.byCategory).toBeUndefined();
    expect(adaptive.header.adventure.keep).toBe(20);
    expect(adaptive.adventure.coverage[0].share).toBeLessThan(1);
    const weak = json(['--words', 'category', '--weak', 'filmy']);
    expect(weak.header.player.lines).toContain('weak at filmy: 0.2 taken off the chance on its words');
    expect(weak.hits.p50).toBeLessThan(category.hits.p50);
    expect(run([...small, '--difficulty', 'adventure']).out).toContain(
      'by category from 2 words (newest 3): weak <= 0.34 score -0.3 share x0.7, strong >= 0.75 score +0.1 share x1.15; each category 1 by word 9, 2 by word 19',
    );
    expect(run([...small, '--weak', 'filmy']).err).toContain('--weak can only be used with --difficulty adventure');
    expect(run([...args, '--weak', 'masala']).code).toBe(1);
  });

  it('plays the schedule or the adaptive words, and compares them on the same seeds', () => {
    const args = [...small, '--difficulty', 'adventure', '--cap', '30', '--json'].filter((a, i) => !(i === 4 || i === 5));
    const json = (extra: string[]) => JSON.parse(run([...args, ...extra]).out);
    const schedule = json(['--words', 'schedule']);
    const adaptive = json(['--words', 'adaptive']);
    expect(schedule.header.adventure.schedule).toBeDefined();
    expect(schedule.header.adventure.adaptive).toBeUndefined();
    expect(adaptive.header.adventure.adaptive).toMatchObject({ kind: 'adaptive', window: 5 });
    expect(adaptive.header.adventure.schedule).toBeUndefined();
    // Without the flag the live switches decide.
    expect(json([])).toEqual(json(['--words', 'category']));
    const both = json(['--words', 'both']);
    // A comparison adds empty club rows to the side that reached fewer clubs; the rest must be the single report.
    const unpadded = (side: typeof both.a, alone: typeof both.a) => ({ ...side, clubs: side.clubs.slice(0, alone.clubs.length) });
    expect(unpadded(both.a, schedule)).toEqual(schedule);
    expect(unpadded(both.b, adaptive)).toEqual(adaptive);
    const text = run([...small, '--difficulty', 'adventure', '--words', 'both']).out;
    expect(text).toContain('then schedule easy from level 1, medium from level 11, hard from level 21');
    expect(text).toContain(
      'then adaptive over 5 words (clean to 1 wrong and no help, okay to 3 wrong and 1 help, struggled beyond or at 2 lives), easy/medium/hard by score from level 11 0.2: 70/30/0, 0.5: 30/70/0, 0.85: 0/80/20; from level 21 0.2: 70/30/0, 0.5: 20/60/20, 0.85: 0/40/60',
    );
  });

  it('uses Medium\'s lives for Classic', () => {
    const json = JSON.parse(run([...small, '--difficulty', 'classic', '--json']).out);
    expect(json.header.flags).toEqual([]);
    expect(json.header.configValues.lives.medium).toBe(defaultGameConfig.lives.medium);
  });

  it('records the rules tier and the schedule a Classic report ran', () => {
    const json = JSON.parse(run([...small, '--difficulty', 'classic', '--json']).out);
    expect(json.header.classic).toEqual({ rules: CLASSIC_RULES.rules, schedule: CLASSIC_RULES.schedule });
    expect(run([...small, '--difficulty', 'classic']).out).toContain('Classic: plays medium rules; schedule easy from level 1, medium from level 11, hard from level 21');
    expect(JSON.parse(run([...small, '--difficulty', 'medium', '--json']).out).header.classic).toBeUndefined();
  });

  it('prints the default cap, 120 today, and the larger default in a comparison', () => {
    expect(run(['--runs', '2']).out).toContain('Word cap: 120 (default)');
    expect(run(['--runs', '2', '--cap', '9']).out).toContain('Word cap: 9 (--cap)');
    files['long.json'] = JSON.stringify({ ladder: [{ crore: 50, hits: 100 }, { crore: 100, hits: 200 }] });
    const cmp = run(['--runs', '2', '--compare', 'current', 'long.json', '--json']);
    expect(JSON.parse(cmp.out).a.header.cap).toBe(315);
    expect(JSON.parse(cmp.out).b.header.cap).toBe(315);
  });

  it('shows usage with --help', () => {
    const r = run(['--help']);
    expect(r.code).toBe(0);
    expect(r.out).toBe(USAGE);
  });

  it('runs a proposed config with --config, and compares with --compare', () => {
    files['proposed.json'] = JSON.stringify({ lives: { easy: 5 } });
    const one = run([...small, '--config', 'proposed.json']);
    expect(one.code).toBe(0);
    expect(one.out).toContain('Config: proposed.json (fnv1a ');
    const two = run([...small, '--compare', 'current', 'proposed.json']);
    expect(two.code).toBe(0);
    expect(two.out).toContain('Side A (baseline)');
    expect(two.out).toContain('delta (B - A)');
    const both = run([...small, '--compare', 'proposed.json', 'proposed.json', '--json']);
    expect(JSON.parse(both.out).deltas.every((d: { delta: number | null }) => d.delta === 0 || d.delta === null)).toBe(true);
  });

  describe('rejects bad input with exit 1 and a reason on stderr', () => {
    it.each([
      [['--runs', '0'], '--runs'],
      [['--runs', '-1'], '--runs'],
      [['--runs', '1.5'], '--runs'],
      [['--runs', 'abc'], '--runs'],
      [['--runs', '100001'], '--runs'],
      [['--seed', '4294967296'], '--seed'],
      [['--cap', '0'], '--cap'],
      [['--runs'], '--runs needs a value'],
      [['--runs', '--json'], '--runs needs a value'],
      [['--runs', '5', '--runs', '6'], 'more than once'],
      [['--bogus'], 'unknown option --bogus'],
      [['extra'], 'unexpected argument'],
      [['--theme', 'sports'], '--theme'],
      [['--difficulty', 'brutal'], '--difficulty'],
      [['--difficulty', 'classic', '--theme', 'masala'], '--theme'],
      [['--words', 'adaptive'], '--words can only be used with --difficulty adventure'],
      [['--difficulty', 'classic', '--words', 'both'], '--words can only be used with --difficulty adventure'],
      [['--difficulty', 'adventure', '--words', 'fast'], '--words must be one of schedule, adaptive, category, both'],
      [['--difficulty', 'adventure', '--words', 'both', '--compare', 'current', 'current'], '--words both and --compare cannot be used together'],
      [['--difficulty', 'adventure', '--theme', 'filmy'], '--theme cannot be used with --difficulty adventure'],
      [['--theme', 'filmy', '--difficulty', 'adventure'], '--theme cannot be used with --difficulty adventure'],
      [['--difficulty', 'adventure', '--bags', 'reset'], '--bags cannot be used with --difficulty adventure'],
      [['--bags', 'carry', '--difficulty', 'adventure'], '--bags cannot be used with --difficulty adventure'],
      [['--preset', 'expert'], '--preset'],
      [['--power-ups', 'always'], '--power-ups'],
      [['--bags', 'sometimes'], '--bags'],
      [['--compare', 'current'], '--compare needs a value'],
      [['--config', 'a.json', '--compare', 'current', 'b.json'], 'cannot be used together'],
    ])('%j', (args, message) => {
      const r = run(args as string[]);
      expect(r.code).toBe(1);
      expect(r.err).toContain(message);
      expect(r.out).toBe('');
    });

    it('a missing file names the path', () => {
      const r = run(['--config', 'nope.json']);
      expect(r.code).toBe(1);
      expect(r.err).toContain('nope.json: cannot read the file');
    });

    it('a file that is not JSON names the path', () => {
      files['bad.json'] = '{ lives: ';
      const r = run(['--config', 'bad.json']);
      expect(r.code).toBe(1);
      expect(r.err).toContain('bad.json: not valid JSON');
    });

    it('an unknown setting names the path and says what is not built yet', () => {
      files['stages.json'] = JSON.stringify({ stages: [{ at: 5 }], recovery: 1 });
      const r = run(['--config', 'stages.json']);
      expect(r.code).toBe(1);
      expect(r.err).toContain('stages.json: stages: unknown setting');
      expect(r.err).toContain('stages.json: recovery: unknown setting');
      expect(r.err).toContain('Other #33 recovery rules are not built yet');
    });

    it('a bad value names the path and the setting', () => {
      files['range.json'] = JSON.stringify({ lives: { easy: 12 }, bossCandidates: 0, removeWrongCount: 'many' });
      const r = run(['--compare', 'current', 'range.json']);
      expect(r.code).toBe(1);
      expect(r.err).toContain('range.json: lives.easy: must be an integer from 1 to 9');
      expect(r.err).toContain('range.json: bossCandidates');
      expect(r.err).toContain('range.json: removeWrongCount');
      expect(r.err).not.toContain('not built yet');
    });

    it('rejects a lives increase past the sign, so current plus one on Easy is refused', () => {
      files['more.json'] = JSON.stringify({ lives: { easy: defaultGameConfig.lives.easy + 1 } });
      expect(run(['--config', 'more.json']).code).toBe(1);
    });

    it('treats an __proto__ key in the file as an unknown setting', () => {
      files['proto.json'] = '{"__proto__": {"bossCandidates": 1}}';
      const r = run(['--config', 'proto.json']);
      expect(r.code).toBe(1);
      expect(r.err).toContain('__proto__: unknown setting');
    });
  });
});
