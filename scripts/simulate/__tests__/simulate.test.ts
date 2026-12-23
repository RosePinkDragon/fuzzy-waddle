import fs from 'node:fs';
import path from 'node:path';

import { poolFor, wordById } from '@/data/words';
import { ADVENTURE_RULES, CLASSIC_RULES, DIFFICULTY_ORDER } from '@/game/config';
import { BANK_WORDS, word } from '@/game/__tests__/helpers';
import { lettersOf } from '@/game/answer';
import { defaultGameConfig, mergeGameConfig, type GameConfigOverride } from '@/game/gameConfig';
import { REVEAL } from '@/game/powerUps';
import { seededRng } from '@/game/rng';
import { noteCompleted, recordOf, runScore, type WordRecord } from '@/game/adventure';
import { beginWord, continueRun } from '@/game/run';
import { reduce, startDoc } from '@/game/runSession';
import { adventureRules } from '@/game/runSnapshot';
import { emptyBag } from '@/game/shuffleBag';
import type { TierStep, Word } from '@/game/types';

import { letterOrder, POLICIES, presetPlayer, scriptedPlayer, type Player } from '../players';
import { bindRules, drawWord, loadConfig, makePool, type PoolInfo } from '../rules';
import { mixSeed, simulateBatch, simulateRun, STREAM, type BagMode, type BatchOptions } from '../simulate';

const FILMY_EASY = makePool(poolFor('filmy', 'easy'));

function options(over: Partial<BatchOptions> & { config?: GameConfigOverride } = {}): BatchOptions {
  const { config, ...rest } = over;
  const loaded = loadConfig(config ?? {});
  if (!loaded.ok) throw new Error(loaded.errors.join('; '));
  return {
    rules: bindRules(loaded.config),
    theme: 'filmy',
    difficulty: 'easy',
    runs: 5,
    seed: 7,
    cap: 30,
    bags: 'carry',
    player: scriptedPlayer('perfect'),
    policy: POLICIES.none,
    pool: FILMY_EASY,
    ...rest,
  };
}

describe('simulateBatch', () => {
  it('plays exactly the requested number of runs', () => {
    const { records } = simulateBatch(options({ runs: 1000, cap: 3 }));
    expect(records).toHaveLength(1000);
    expect(records.map((r) => r.runIndex)).toEqual(Array.from({ length: 1000 }, (_, i) => i));
  });

  it('gives identical results for identical inputs, and never touches Math.random', () => {
    const spy = jest.spyOn(Math, 'random').mockImplementation(() => {
      throw new Error('Math.random must not be used');
    });
    try {
      const player: Player = { ...scriptedPlayer('oneMiss'), name: 'x' };
      const a = simulateBatch(options({ runs: 30, player, policy: POLICIES.greedy }));
      const b = simulateBatch(options({ runs: 30, player, policy: POLICIES.greedy }));
      expect(JSON.stringify(b.records)).toBe(JSON.stringify(a.records));
    } finally {
      spy.mockRestore();
    }
  });

  it('changes the word sequence with the seed', () => {
    const a = simulateBatch(options({ seed: 1 })).records[0].wordIds;
    const b = simulateBatch(options({ seed: 2 })).records[0].wordIds;
    expect(a).not.toEqual(b);
  });

  it('keeps game draws on their own stream: the player consuming rolls does not change the words', () => {
    const base = scriptedPlayer('perfect');
    const greedyForRolls: Player = {
      ...base,
      choose(run, rng) {
        for (let i = 0; i < 5; i += 1) rng();
        return base.choose(run, rng);
      },
    };
    const a = simulateBatch(options({ runs: 8, player: base }));
    const b = simulateBatch(options({ runs: 8, player: greedyForRolls }));
    expect(b.records.map((r) => r.wordIds)).toEqual(a.records.map((r) => r.wordIds));
  });

  it('derives different seeds for each stream, run and word', () => {
    const seeds = new Set([
      mixSeed(7, 0, STREAM.draw),
      mixSeed(7, 0, STREAM.effect),
      mixSeed(7, 0, STREAM.player),
      mixSeed(7, 1, STREAM.draw),
      mixSeed(8, 0, STREAM.draw),
    ]);
    expect(seeds.size).toBe(5);
  });

  describe('paired comparison', () => {
    it('follows the same words until a changed setting alters the path', () => {
      // Fresh bags: a carried bag would hand run N the leftovers of run N-1's boss pick.
      const current = simulateBatch(options({ runs: 6, bags: 'reset' }));
      const proposed = simulateBatch(options({ runs: 6, bags: 'reset', config: { bossCandidates: 1 } }));
      for (let i = 0; i < 6; i += 1) {
        // The first boss is the 10th word, so the first 9 draws don't depend on bossCandidates.
        expect(proposed.records[i].wordIds.slice(0, 9)).toEqual(current.records[i].wordIds.slice(0, 9));
      }
    });
  });

  describe('golden runs', () => {
    it('Easy, one wrong guess per word, no power-ups: every run is lost on word 9 with 8 hits and no club', () => {
      // No lives won back, so each word's miss adds up.
      const { records } = simulateBatch(options({ runs: 40, cap: 120, player: scriptedPlayer('oneMiss'), config: { livesBackOnSolve: 0 } }));
      expect(records).toHaveLength(40);
      for (const r of records) {
        expect(r.outcome).toBe('lost');
        expect(r.words).toBe(9);
        expect(r.hits).toBe(8);
        expect(r.clubs).toBe(0);
      }
    });

    it('wins lives back on each solve, so one miss per word never runs out under the live rules', () => {
      const { records } = simulateBatch(options({ runs: 10, cap: 45, player: scriptedPlayer('oneMiss') }));
      for (const r of records) expect(r).toMatchObject({ outcome: 'capped', words: 45, hits: 45 });
    });

    it('a player who never misses loses no life, wins every boss and is capped, not lost', () => {
      const { records } = simulateBatch(options({ runs: 20, cap: 45 }));
      for (const r of records) {
        expect(r.outcome).toBe('capped');
        expect(r.words).toBe(45);
        expect(r.hits).toBe(45);
        expect(r.misses.every((m) => m === 0)).toBe(true);
        expect(r.bosses.map((b) => b.wordIndex)).toEqual([9, 19, 34]);
        expect(r.bosses.every((b) => b.won)).toBe(true);
        expect(r.clubs).toBe(3);
      }
    });

    it('one more life lasts at least as long with the same scripted guesses', () => {
      const lastedWords = (difficulty: 'easy' | 'medium', lives: number) =>
        simulateBatch(
          options({
            difficulty,
            theme: 'filmy',
            runs: 10,
            cap: 120,
            player: scriptedPlayer('oneMiss'),
            pool: makePool(poolFor('filmy', difficulty)),
            config: { lives: { [difficulty]: lives }, livesBackOnSolve: 0 },
          }),
        ).records.map((r) => r.words);
      // `lives.easy` is already 9, the most the validator allows, so the +1 step is 8 -> 9.
      const easy8 = lastedWords('easy', 8);
      const easy9 = lastedWords('easy', 9);
      const medium7 = lastedWords('medium', 7);
      const medium8 = lastedWords('medium', 8);
      easy8.forEach((n, i) => expect(easy9[i]).toBeGreaterThanOrEqual(n));
      medium7.forEach((n, i) => expect(medium8[i]).toBeGreaterThanOrEqual(n));
      expect(easy8[0]).toBe(8);
      expect(easy9[0]).toBe(9);
      expect(medium7[0]).toBe(7);
      expect(medium8[0]).toBe(8);
    });
  });

  describe('config wiring', () => {
    const ladder = { ladder: [{ crore: 50, hits: 5 }, { crore: 100, hits: 12 }] };

    it('puts boss words at the injected ladder: hits 5 and 12 give word 5 and word 12', () => {
      const { records } = simulateBatch(options({ runs: 5, cap: 14, config: ladder }));
      for (const r of records) {
        expect(r.bosses.map((b) => [b.club, b.wordIndex + 1])).toEqual([
          [0, 5],
          [1, 12],
        ]);
        expect(r.clubs).toBe(2);
      }
    });

    it('hands the ladder to applyPowerUp: a Reveal that finishes the boss at 4 hits enters the 50 Cr club', () => {
      const loaded = loadConfig({ ...ladder, startPowerUps: [40, 0, 0, 0] });
      if (!loaded.ok) throw new Error('config');
      const rules = bindRules(loaded.config);
      let run = rules.startRun('filmy', 'easy');
      run = { ...run, hits: 4 };
      expect(rules.nextIsBoss(run)).toBe(true);
      const drawn = drawWord(rules, run, { remaining: [] }, FILMY_EASY, seededRng(1));
      expect(drawn.boss).toBe(true);
      run = drawn.run;
      for (let i = 0; i < 60 && run.status === 'playing'; i += 1) run = rules.applyPowerUp(run, REVEAL, seededRng(2)).run;
      expect(run.status).toBe('milestone');
      expect(run.hits).toBe(5);
      expect(run.lastClub?.crore).toBe(50);
    });

    it('hands the ladder to guess: solving the boss at 4 hits with real guesses enters the 50 Cr club', () => {
      const loaded = loadConfig(ladder);
      if (!loaded.ok) throw new Error('config');
      const rules = bindRules(loaded.config);
      const drawn = drawWord(rules, { ...rules.startRun('filmy', 'easy'), hits: 4 }, { remaining: [] }, FILMY_EASY, seededRng(1));
      expect(drawn.boss).toBe(true);
      let run = drawn.run;
      const letters = [...lettersOf(run.current!.word.answer)];
      letters.forEach((l, i) => {
        expect(run.status).toBe('playing');
        run = rules.guess(run, l).run;
        if (i < letters.length - 1) expect(run.status).toBe('playing');
      });
      expect(run.status).toBe('milestone');
      expect(run.hits).toBe(5);
      expect(run.lastClub?.crore).toBe(50);
    });

    it('starts each run from the injected power-up counts', () => {
      const loaded = loadConfig({ startPowerUps: [5, 6, 7, 8] });
      if (!loaded.ok) throw new Error('config');
      expect(bindRules(loaded.config).startRun('filmy', 'easy').powerUps).toEqual([5, 6, 7, 8]);
      expect(bindRules(defaultGameConfig).startRun('filmy', 'easy').powerUps).toEqual([2, 1, 1, 1]);
    });

    it('does not let one run change the config the next run sees', () => {
      const loaded = loadConfig({ startPowerUps: [3, 3, 3, 3], lives: { easy: 6 } });
      if (!loaded.ok) throw new Error('config');
      const before = JSON.parse(JSON.stringify(loaded.config));
      const rules = bindRules(loaded.config);
      const run = () => simulateBatch({ ...options({ runs: 20, policy: POLICIES.greedy, player: scriptedPlayer('oneMiss') }), rules });
      const first = run();
      const second = run();
      expect(loaded.config).toEqual(before);
      expect(Object.isFrozen(loaded.config)).toBe(true);
      expect(Object.isFrozen(loaded.config.lives)).toBe(true);
      expect(Object.isFrozen(loaded.config.startPowerUps)).toBe(true);
      expect(JSON.stringify(second.records)).toBe(JSON.stringify(first.records));
    });
  });

  describe('bags', () => {
    const pool = (n: number): PoolInfo => makePool(Array.from({ length: n }, (_, i): Word => word(`WORD ${'X'.repeat(i + 1)}`, 'easy', `t${i}`)));
    const play = (bags: BagMode, size: number, cap: number, runs: number) =>
      simulateBatch(options({ bags, runs, cap, pool: pool(size), seed: 3, config: { ladder: [{ crore: 50, hits: 900 }, { crore: 100, hits: 901 }] } })).records;

    it('carry: one bag cycle runs across run boundaries with no repeats inside a cycle', () => {
      const records = play('carry', 3, 2, 9);
      const flat = records.flatMap((r) => r.wordIds);
      for (let i = 0; i + 3 <= flat.length; i += 3) expect(new Set(flat.slice(i, i + 3)).size).toBe(3);
      // Run 1 starts with the word run 0 left in the bag.
      const left = ['t0', 't1', 't2'].find((id) => !records[0].wordIds.includes(id));
      expect(records[1].wordIds[0]).toBe(left);
      expect(records.every((r) => r.repeats === 0)).toBe(true);
    });

    it('reset: each run starts with a fresh cycle, so cycles no longer line up across runs', () => {
      const cycles = (rs: ReturnType<typeof play>) => {
        const flat = rs.flatMap((r) => r.wordIds);
        let whole = 0;
        for (let i = 0; i + 3 <= flat.length; i += 3) whole += new Set(flat.slice(i, i + 3)).size === 3 ? 1 : 0;
        return whole;
      };
      const carry = play('carry', 3, 2, 30);
      const reset = play('reset', 3, 2, 30);
      expect(cycles(carry)).toBe(20);
      expect(cycles(reset)).toBeLessThan(20);
      expect(reset.every((r) => r.repeats === 0)).toBe(true);
      // A reset run can start with a word the previous run just played; a carried bag can't until it refills.
      const first = play('reset', 3, 2, 1)[0].wordIds;
      expect(new Set(first).size).toBe(2);
    });

    it('counts a repeat when a run outlasts the pool (hand trace)', () => {
      // Pool of 2: words 1-2 fill the cycle, word 3 starts the next one and must repeat.
      expect(play('carry', 2, 3, 1)[0].repeats).toBe(1);
      expect(play('reset', 2, 5, 1)[0].repeats).toBe(3);
      expect(play('carry', 4, 3, 1)[0].repeats).toBe(0);
    });
  });
});

describe('rule wiring', () => {
  const dir = path.resolve(__dirname, '..');
  const RULE_NAMES = ['startRun', 'nextIsBoss', 'drawBoss', 'drawAdventure', 'recordOf', 'guess', 'applyPowerUp', 'continueRun', 'ladderFor', 'maxLives', 'livesLeft', 'settleIfSolved'];

  it('only rules.ts imports the game functions that take a config or ladder', () => {
    const offenders: string[] = [];
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
      if (file === 'rules.ts') continue;
      const text = fs.readFileSync(path.join(dir, file), 'utf8');
      for (const m of text.matchAll(/import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*'(?:@\/game|\.\.?\/)[^']*'/g)) {
        const names = m[1].split(',').map((n) => n.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0]);
        for (const n of names) if (RULE_NAMES.includes(n)) offenders.push(`${file}: ${n}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('does not import whole game modules by namespace or require them', () => {
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.ts') && f !== 'rules.ts')) {
      const text = fs.readFileSync(path.join(dir, file), 'utf8');
      expect(text).not.toMatch(/import\s*\*\s*as\s+\w+\s+from\s*'@\/game\/(run|powerUps|shuffleBag|gameConfig)'/);
      expect(text).not.toMatch(/require\(/);
    }
  });

  it('drawWord still mirrors runSession.drawInto: update drawWord in scripts/simulate/rules.ts if this fails', () => {
    const session = fs.readFileSync(path.resolve(__dirname, '../../../src/game/runSession.ts'), 'utf8');
    const start = session.indexOf('function drawInto(');
    expect(start).toBeGreaterThan(-1);
    const body = session.slice(start, session.indexOf('\n}\n', start));
    for (const call of [
      'env.content.pool(',
      'rules.pool)',
      'drawBoss(bag, pool, env.rng, rules.config.bossCandidates)',
      'drawNext(bag, pool.map((w) => w.id), env.rng)',
      'drawScheduled(bag, pool, env.rng, tierForLevel(rules.draw.steps, run.hits + 1))',
      'drawAdventure(bag, pool, env.rng,',
      '...adventureDrawOptions(rules.draw, run.hits + 1, history)',
      'switch (rules.draw.kind)',
      "case 'bag':",
      "case 'schedule':",
      "case 'adventure':",
      'beginWord(run, word, boss)',
    ]) {
      expect(`${call} in drawInto:${body.includes(call)}`).toBe(`${call} in drawInto:true`);
    }
    const simRules = fs.readFileSync(path.resolve(__dirname, '../rules.ts'), 'utf8');
    expect(simRules).toContain('...adventureDrawOptions(adventure.rule, run.hits + 1, adventure.history)');
    // The boss decision is made by the callers of drawInto, from the saved ladder.
    expect(session).toContain('ladderOf(rules).isBossWord(0)');
    expect(session).toContain('ladder.isBossWord(ready.hits)');
  });

  it('startDoc and simulateRun both apply the shared start-of-run check, and neither keeps a private copy', () => {
    const session = fs.readFileSync(path.resolve(__dirname, '../../../src/game/runSession.ts'), 'utf8');
    const sim = fs.readFileSync(path.resolve(__dirname, '../simulate.ts'), 'utf8');
    const bodyOf = (text: string, signature: string) => {
      const start = text.indexOf(signature);
      expect(start).toBeGreaterThan(-1);
      return text.slice(start, text.indexOf('\n}\n', start));
    };
    expect(bodyOf(session, 'export function startDoc(')).toContain("startingBag(bag, env.content.pool(theme, difficulty, rules.pool), rules.draw.steps)");
    expect(bodyOf(sim, 'export function simulateRun(')).toContain('startingBag(o.bag, pool.words, schedule)');
    for (const text of [session, sim]) {
      expect(text).toMatch(/import \{[^}]*\bstartingBag\b[^}]*\} from '(@\/game\/|\.\/)shuffleBag'/);
      expect(text).not.toMatch(/function startingBag/);
    }
  });

  it('never reads Math.random or the clock', () => {
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
      const text = fs.readFileSync(path.join(dir, file), 'utf8');
      expect(text).not.toMatch(/Math\.random|Date\.now|new Date|defaultRng/);
    }
  });
});

describe('drawWord', () => {
  it('draws a boss word when the next hit enters a club, and a normal word otherwise', () => {
    const rules = bindRules(defaultGameConfig);
    const rng = seededRng(5);
    const start = rules.startRun('filmy', 'easy');
    const first = drawWord(rules, start, { remaining: [] }, FILMY_EASY, rng);
    expect(first.boss).toBe(false);
    expect(first.bossBagSize).toBeUndefined();
    const atNine = drawWord(rules, { ...start, hits: 9 }, { remaining: [] }, FILMY_EASY, rng);
    expect(atNine.boss).toBe(true);
    expect(atNine.run.current?.isBoss).toBe(true);
    expect(atNine.bossBagSize).toBe(FILMY_EASY.ids.length);
    expect(beginWord(start, atNine.run.current!.word, true).current?.word.id).toBe(atNine.run.current?.word.id);
  });

  it('only uses the injected settings, not the live ones', () => {
    const cfg = mergeGameConfig(defaultGameConfig, { bossCandidates: 1 });
    const rules = bindRules(cfg);
    const hardest = [...FILMY_EASY.words].sort((a, b) => b.answer.length - a.answer.length)[0];
    const seen = new Set<string>();
    for (let s = 0; s < 30; s += 1) {
      const d = drawWord(rules, { ...rules.startRun('filmy', 'easy'), hits: 9 }, { remaining: [] }, FILMY_EASY, seededRng(s));
      seen.add(d.run.current!.word.id);
    }
    expect(seen.size).toBe(1);
    expect(hardest).toBeDefined();
  });

  describe('with a schedule', () => {
    const steps: TierStep[] = [
      { from: 1, tier: 'easy' },
      { from: 3, tier: 'medium' },
      { from: 5, tier: 'hard' },
    ];
    const bank = makePool(BANK_WORDS);
    // A ladder far away, so no boss round is in play.
    const rules = bindRules(mergeGameConfig(defaultGameConfig, { ladder: [{ crore: 50, hits: 900 }, { crore: 100, hits: 901 }] }));

    it('draws the tier of the level hits + 1, and never a word twice', () => {
      const rng = seededRng(4);
      let run = rules.startRun('filmy', 'medium');
      let bag = { remaining: [] as string[] };
      const tiers: string[] = [];
      const ids: string[] = [];
      for (let hits = 0; hits < 6; hits += 1) {
        const drawn = drawWord(rules, { ...run, hits }, bag, bank, rng, steps);
        run = drawn.run;
        bag = drawn.bag;
        tiers.push(drawn.run.current!.word.difficulty);
        ids.push(drawn.run.current!.word.id);
      }
      expect(tiers).toEqual(['easy', 'easy', 'medium', 'medium', 'hard', 'hard']);
      expect(new Set(ids).size).toBe(6);
    });
  });
});

describe('drawWord and the saved-run core on an Adventure run', () => {
  const bank = makePool(poolFor('adventure', 'medium', DIFFICULTY_ORDER));

  it.each([1, 7, 42])('draw the same words for seed %s, bosses and the category rule included', (seed) => {
    const levels = 45;
    const env = { rng: seededRng(seed), content: { pool: poolFor, byId: wordById }, newRunId: () => 'run' };
    let doc = startDoc('adventure', 'adventure', { bag: emptyBag(), best: null }, env)!;
    const viaReduce: string[] = [];
    for (let level = 1; level <= levels; level += 1) {
      viaReduce.push(doc.run.current!.word.id);
      for (const letter of lettersOf(doc.run.current!.word.answer)) {
        const r = reduce(doc, { type: 'guess', letter }, env);
        if (r.kind === 'changed') doc = r.doc;
      }
      const r = reduce(doc, { type: 'continue' }, env);
      if (r.kind === 'changed') doc = r.doc;
    }

    const start = startDoc('adventure', 'adventure', { bag: emptyBag(), best: null }, { ...env, rng: seededRng(seed) })!;
    const rules = bindRules(start.rules.config);
    const rng = seededRng(seed);
    const rule = start.rules.draw;
    if (rule.kind !== 'adventure') throw new Error('not an Adventure rule');
    let run = rules.startRun('adventure', 'medium');
    let bag = emptyBag();
    let history: WordRecord[] = [];
    const viaDrawWord: string[] = [];
    for (let level = 1; level <= levels; level += 1) {
      const drawn = drawWord(rules, run, bag, bank, rng, null, { rule, history });
      bag = drawn.bag;
      viaDrawWord.push(drawn.run.current!.word.id);
      let solved = drawn.run;
      for (const letter of lettersOf(solved.current!.word.answer)) solved = rules.guess(solved, letter).run;
      history = noteCompleted({ history }, recordOf(drawn.run, solved, rules.config)!, rule.keep).history;
      run = continueRun(solved);
    }
    expect(viaDrawWord).toEqual(viaReduce);
    expect(new Set(viaReduce).size).toBe(levels);
  });
});

describe('an Adventure batch', () => {
  const draw = adventureRules().draw;
  if (draw.kind !== 'adventure') throw new Error('not an Adventure rule');
  const everything = poolFor('adventure', ADVENTURE_RULES.rules, DIFFICULTY_ORDER);
  const adventure = (over: Partial<BatchOptions> = {}) =>
    simulateBatch(
      options({
        theme: 'adventure',
        difficulty: ADVENTURE_RULES.rules,
        adventure: draw,
        pool: makePool(everything),
        player: presetPlayer('casual', letterOrder(everything)),
        policy: POLICIES.greedy,
        runs: 12,
        cap: 45,
        ...over,
      }),
    );

  it('never plays the same category twice in a row while the pool has another one unused', () => {
    const { records } = adventure({ player: scriptedPlayer('perfect'), policy: POLICIES.none, runs: 6 });
    expect(records.every((r) => r.words === 45)).toBe(true);
    for (const r of records) {
      expect(r.categories).toEqual(r.wordIds.map((id) => wordById(id)!.category));
      r.categories.forEach((c, i) => i > 0 && expect(c).not.toBe(r.categories[i - 1]));
    }
  });

  it('allows a repeat only once every other category is used up', () => {
    const filmy = everything.filter((w) => w.category === 'filmy').slice(0, 6);
    const khana = everything.filter((w) => w.category === 'khana').slice(0, 2);
    const { records } = adventure({ pool: makePool([...filmy, ...khana]), player: scriptedPlayer('perfect'), runs: 10, cap: 8 });
    for (const r of records) {
      expect(r.words).toBe(8);
      r.categories.forEach((c, i) => {
        if (i === 0 || c !== r.categories[i - 1]) return;
        const others = r.categories.slice(0, i).filter((x) => x !== c).length;
        expect(others).toBe(c === 'filmy' ? 2 : 6);
      });
    }
  });

  it('starts every run from an empty bag, whatever the bag mode says', () => {
    const carried = adventure({ bags: 'carry' }).records;
    expect(adventure({ bags: 'reset' }).records).toEqual(carried);
    // A carried bag that is non-empty: the run must still ignore it.
    const alone = simulateRun({ ...adventure().options, runIndex: 5, bag: { remaining: everything.slice(0, 40).map((w) => w.id) } });
    expect(carried[5]).toEqual(alone.record);
  });

  it('is repeatable for a seed and changes with it', () => {
    const a = adventure().records;
    expect(adventure().records).toEqual(a);
    expect(adventure({ seed: 8 }).records[0].wordIds).not.toEqual(a[0].wordIds);
  });

  it('keeps its history through the game\'s own recordOf and noteCompleted, with no copy of either', () => {
    const sim = fs.readFileSync(path.resolve(__dirname, '../simulate.ts'), 'utf8');
    const rulesText = fs.readFileSync(path.resolve(__dirname, '../rules.ts'), 'utf8');
    expect(sim).toMatch(/import \{[^}]*\bnoteCompleted\b[^}]*\} from '@\/game\/adventure'/);
    expect(rulesText).toMatch(/import \{[^}]*\brecordOf\b[^}]*\} from '@\/game\/adventure'/);
    for (const text of [sim, rulesText]) expect(text).not.toMatch(/function (recordOf|noteCompleted|previousCategory|tierWeights)/);
  });

  it('records the run score as each word is drawn, under either later rule', () => {
    for (const adaptive of [false, true]) {
      const rule = adventureRules(undefined, adaptive).draw;
      if (rule.kind !== 'adventure') throw new Error('not an Adventure rule');
      const { records } = adventure({ adventure: rule, player: scriptedPlayer('perfect'), policy: POLICIES.none, runs: 2, cap: 20 });
      // A perfect solver: nothing finished is the middle, then each clean word adds a tenth, up to 1.
      for (const r of records) expect(r.scores!.slice(0, 8)).toEqual([0.5, 0.6, 0.7, 0.8, 0.9, 1, 1, 1]);
    }
    expect(runScore([], ADVENTURE_RULES.adaptive)).toBe(0.5);
  });

  it('draws only easy words in the calibration levels', () => {
    const { records } = adventure({ player: scriptedPlayer('perfect'), policy: POLICIES.none, runs: 30, cap: 20 });
    // Level 10 is the first boss round, which the boss rule draws.
    for (const r of records) expect(r.tiers.slice(0, 9)).toEqual(Array(9).fill('easy'));
  });
});

describe('a Classic batch', () => {
  const classic = (over: Partial<BatchOptions> = {}) =>
    simulateBatch(
      options({
        theme: 'filmy',
        difficulty: 'medium',
        schedule: CLASSIC_RULES.schedule,
        pool: makePool(poolFor('filmy', 'medium', DIFFICULTY_ORDER)),
        player: presetPlayer('casual', letterOrder(poolFor('filmy', 'medium', DIFFICULTY_ORDER))),
        policy: POLICIES.greedy,
        runs: 60,
        cap: 40,
        ...over,
      }),
    );

  it('records the tier and level of every word, and the level is the hits so far plus one', () => {
    for (const r of classic().records) {
      expect(r.tiers).toHaveLength(r.words);
      expect(r.levels).toEqual(Array.from({ length: r.words }, (_, i) => i + 1));
      r.tiers.slice(0, 5).forEach((tier) => expect(tier).toBe('easy'));
    }
  });

  it('opens every run on easy words in carry mode, because the start check gives it a fresh cycle', () => {
    const { records } = classic({ bags: 'carry' });
    expect(records.length).toBeGreaterThan(10);
    for (const r of records) expect(r.tiers.slice(0, Math.min(5, r.words))).toEqual(Array(Math.min(5, r.words)).fill('easy'));
  });

  it('plays the same words in carry and reset mode for run 0, and is repeatable', () => {
    const a = classic({ bags: 'carry' }).records;
    expect(classic({ bags: 'carry' }).records).toEqual(a);
    expect(classic({ bags: 'reset' }).records[0].wordIds).toEqual(a[0].wordIds);
  });

  it('leaves the records of Easy, Medium and Hard without a schedule unchanged in shape', () => {
    const { records } = simulateBatch(options({ runs: 3, cap: 5 }));
    for (const r of records) expect(r.tiers.every((t) => t === 'easy')).toBe(true);
  });
});
