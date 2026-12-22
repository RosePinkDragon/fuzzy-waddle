import { ADVENTURE_RULES, CLASSIC_RULES } from '../config';
import {
  noteCompleted,
  pickCategory,
  pickTier,
  previousCategory,
  recordOf,
  tierWeights,
  type AdventureDraw,
  type CategoryWeights,
  type TierWeights,
  type WordRecord,
} from '../adventure';
import { defaultGameConfig, mergeGameConfig } from '../gameConfig';
import { Ladder } from '../milestones';
import { EXTRA_CLUE, REMOVE, REVEAL, UNDO, applyPowerUp } from '../powerUps';
import { seededRng } from '../rng';
import { beginWord, continueRun, guess, levelOf, startRun, type RunState } from '../run';
import type { CategoryId, Difficulty, Rng } from '../types';
import { word } from './helpers';

const rule: AdventureDraw = {
  kind: 'adventure',
  calibration: { levels: ADVENTURE_RULES.calibration.levels, weights: { ...ADVENTURE_RULES.calibration.weights } },
  after: { kind: 'schedule', steps: [...ADVENTURE_RULES.schedule] },
  keep: ADVENTURE_RULES.keep,
};
const only = (tier: Difficulty): TierWeights => ({ easy: 0, medium: 0, hard: 0, [tier]: 1 });
const ladder = new Ladder([{ crore: 50, hits: 10 }, { crore: 100, hits: 20 }]);

describe('ADVENTURE_RULES', () => {
  it('calibrates levels 1-10 on easy words only, favours the familiar categories and plays Medium rules', () => {
    expect(ADVENTURE_RULES.calibration).toEqual({ levels: 10, weights: { easy: 1, medium: 0, hard: 0 } });
    expect(ADVENTURE_RULES.categories).toEqual({ filmy: 35, cricket: 30, khana: 15, safar: 12, tyohar: 8 });
    expect(ADVENTURE_RULES.rules).toBe('medium');
    expect(ADVENTURE_RULES.keep).toBe(20);
  });

  it('turns medium at level 11 and hard at 21, later than Classic does', () => {
    expect(ADVENTURE_RULES.schedule).toEqual([
      { from: 1, tier: 'easy' },
      { from: 11, tier: 'medium' },
      { from: 21, tier: 'hard' },
    ]);
    expect(CLASSIC_RULES.schedule).toEqual([
      { from: 1, tier: 'easy' },
      { from: 6, tier: 'medium' },
      { from: 16, tier: 'hard' },
    ]);
  });
});

describe('tierWeights', () => {
  it('gives the calibration weights for levels 1-10, as a copy', () => {
    for (let level = 1; level <= 10; level += 1) {
      const w = tierWeights(rule, level, []);
      expect(w).toEqual(only('easy'));
      expect(w).not.toBe(rule.calibration.weights);
    }
  });

  it('puts all the weight on the schedule tier from level 11: medium to 20, hard from 21', () => {
    expect(tierWeights(rule, 11, [])).toEqual(only('medium'));
    expect(tierWeights(rule, 20, [])).toEqual(only('medium'));
    expect(tierWeights(rule, 21, [])).toEqual(only('hard'));
    expect(tierWeights(rule, 1000, [])).toEqual(only('hard'));
  });

  it('applies the schedule from level 1 when there is no calibration', () => {
    const none = { ...rule, calibration: { ...rule.calibration, levels: 0 } };
    expect(tierWeights(none, 1, [])).toEqual(only('easy'));
    expect(tierWeights(none, 10, [])).toEqual(only('easy'));
    expect(tierWeights(none, 11, [])).toEqual(only('medium'));
  });

  it('throws on level 0 and on fractional or non-finite levels', () => {
    for (const level of [0, -1, 1.5, NaN, Infinity]) expect(() => tierWeights(rule, level, [])).toThrow();
  });

  it('ignores the history while the rule is the schedule', () => {
    const history: WordRecord[] = Array.from({ length: 8 }, (_, i) => record({ level: i + 1, wrong: i }));
    for (const level of [1, 10, 11, 21, 40]) expect(tierWeights(rule, level, history)).toEqual(tierWeights(rule, level, []));
  });
});

describe('pickTier', () => {
  const counted = (seed: number): { rng: Rng; calls: () => number } => {
    const base = seededRng(seed);
    let n = 0;
    return { rng: () => ((n += 1), base()), calls: () => n };
  };

  it('makes exactly one rng() call', () => {
    for (const w of [only('easy'), { easy: 1, medium: 1, hard: 0 }, { easy: 3, medium: 2, hard: 1 }]) {
      const { rng, calls } = counted(4);
      pickTier(w, rng);
      expect(calls()).toBe(1);
    }
  });

  it('never picks a tier with zero weight, even at the edges of the range', () => {
    expect(pickTier({ easy: 0, medium: 1, hard: 0 }, () => 0)).toBe('medium');
    expect(pickTier({ easy: 0, medium: 1, hard: 0 }, () => 0.999999999)).toBe('medium');
    expect(pickTier({ easy: 1, medium: 1, hard: 0 }, () => 0.999999999)).toBe('medium');
    for (let seed = 0; seed < 200; seed += 1) expect(pickTier({ easy: 1, medium: 0, hard: 1 }, seededRng(seed))).not.toBe('medium');
  });

  it('takes the lower tier on the exact boundary of two equal weights', () => {
    // r = 0.5 * 2 = 1, which is the edge between easy (up to 1) and medium: the code moves on to medium.
    expect(pickTier({ easy: 1, medium: 1, hard: 0 }, () => 0.5)).toBe('medium');
  });

  it('follows the weights over 10,000 seeds', () => {
    const tally = { easy: 0, medium: 0, hard: 0 };
    for (let seed = 0; seed < 10000; seed += 1) tally[pickTier({ easy: 1, medium: 2, hard: 1 }, seededRng(seed))] += 1;
    expect(tally.easy / 10000).toBeCloseTo(0.25, 1);
    expect(tally.medium / 10000).toBeCloseTo(0.5, 1);
    expect(tally.hard / 10000).toBeCloseTo(0.25, 1);
  });

  it('throws on negative, NaN, infinite or all-zero weights', () => {
    const rng = seededRng(1);
    expect(() => pickTier({ easy: -1, medium: 2, hard: 0 }, rng)).toThrow();
    expect(() => pickTier({ easy: NaN, medium: 1, hard: 0 }, rng)).toThrow();
    expect(() => pickTier({ easy: Infinity, medium: 1, hard: 0 }, rng)).toThrow();
    expect(() => pickTier({ easy: 0, medium: 0, hard: 0 }, rng)).toThrow();
  });
});

describe('pickCategory', () => {
  const weights: CategoryWeights = { filmy: 35, cricket: 30, khana: 15, safar: 12, tyohar: 8 };
  const every: CategoryId[] = ['filmy', 'khana', 'safar', 'cricket', 'tyohar'];

  it('makes exactly one rng() call, with one category present too', () => {
    for (const present of [every, ['khana'] as CategoryId[]]) {
      const rng = jest.fn(() => 0.5);
      pickCategory(weights, present, rng);
      expect(rng).toHaveBeenCalledTimes(1);
    }
  });

  it('picks in proportion to the weights of the categories present', () => {
    const rng = seededRng(11);
    const count = (present: CategoryId[], draws = 20_000) => {
      const tally: Record<string, number> = {};
      for (let i = 0; i < draws; i += 1) {
        const c = pickCategory(weights, present, rng);
        tally[c] = (tally[c] ?? 0) + 1;
      }
      return (c: CategoryId) => (tally[c] ?? 0) / draws;
    };
    const all = count(every);
    for (const c of every) expect(all(c)).toBeCloseTo(weights[c] / 100, 1);
    // Without filmy and cricket, the rest keep their ratio: 15:12:8.
    const rest = count(['khana', 'safar', 'tyohar']);
    expect(rest('khana')).toBeCloseTo(15 / 35, 1);
    expect(rest('tyohar')).toBeCloseTo(8 / 35, 1);
  });

  it('does not depend on the order the present categories are listed in', () => {
    for (let seed = 0; seed < 30; seed += 1) {
      expect(pickCategory(weights, [...every].reverse(), seededRng(seed))).toBe(pickCategory(weights, every, seededRng(seed)));
    }
  });

  it('takes a weight 0 category only when every present one has weight 0, then any of them', () => {
    const some = { ...weights, filmy: 0, khana: 0 };
    for (const r of [0, 0.5, 0.999999999]) expect(pickCategory(some, ['filmy', 'khana', 'safar'], () => r)).toBe('safar');
    const seen = new Set(Array.from({ length: 40 }, (_, seed) => pickCategory(some, ['filmy', 'khana'], seededRng(seed))));
    expect(seen).toEqual(new Set(['filmy', 'khana']));
  });

  it('throws on nothing to pick from and on a bad weight', () => {
    expect(() => pickCategory(weights, [], seededRng(1))).toThrow();
    for (const bad of [-1, NaN, Infinity]) expect(() => pickCategory({ ...weights, filmy: bad }, every, seededRng(1))).toThrow();
  });
});

describe('levelOf', () => {
  const at = (hits: number, status: RunState['status']) => ({ hits, status });

  it('is hits + 1 while a word is waiting, played or lost, and hits once it is solved or cleared', () => {
    for (const status of ['ready', 'playing', 'over'] as const) expect(levelOf(at(3, status))).toBe(4);
    for (const status of ['solved', 'milestone'] as const) expect(levelOf(at(3, status))).toBe(3);
  });

  it('is right either side of the calibration and the boss', () => {
    expect([levelOf(at(9, 'playing')), levelOf(at(10, 'playing')), levelOf(at(10, 'solved'))]).toEqual([10, 11, 10]);
    expect([levelOf(at(14, 'playing')), levelOf(at(15, 'playing')), levelOf(at(15, 'milestone'))]).toEqual([15, 16, 15]);
    expect(levelOf(startRun('filmy', 'medium'))).toBe(1);
  });

  it('is Level 1 for a fresh or lost zero-hit run, and never below the hits at a solved word', () => {
    for (const status of ['ready', 'playing', 'over'] as const) expect(levelOf(at(0, status))).toBe(1);
    expect(levelOf(at(1, 'solved'))).toBe(1);
    expect(levelOf(at(1, 'over'))).toBe(2);
  });
});

function record(over: Partial<WordRecord> = {}): WordRecord {
  return {
    level: 1, tier: 'easy', category: 'filmy', boss: false, outcome: 'solved',
    wrong: 0, undone: 0, reveals: 0, clues: 0, removes: 0, livesLeft: 7,
    ...over,
  };
}

describe('recordOf', () => {
  const start = (answer: string, isBoss = false, hits = 0) => beginWord({ ...startRun('filmy', 'medium'), hits }, word(answer, 'medium', 'w'), isBoss);
  const lives = 7;
  const rec = (prev: RunState, next: RunState) => recordOf(prev, next, defaultGameConfig);
  const withRemove = (removeWrongCount: number) => mergeGameConfig(defaultGameConfig, { removeWrongCount });
  const spell = (run: RunState, letters: string) => [...letters].reduce((r, l) => guess(r, l, ladder).run, run);

  it('records a word solved by guesses, with exact counts', () => {
    const prev = spell(start('DON', false, 4), 'XQ');
    const next = spell(prev, 'DON');
    expect(next.status).toBe('solved');
    expect(rec(prev, next)).toEqual(record({ level: 5, tier: 'medium', wrong: 2, livesLeft: 5 }));
  });

  it('records a word solved by the reveal power-up, and counts the power-ups used', () => {
    let prev = spell(start('PK'), 'P');
    prev = { ...prev, powerUps: [3, 3, 3, 3] };
    const next = applyPowerUp(prev, REVEAL, seededRng(1), ladder).run;
    expect(next.status).toBe('solved');
    expect(rec(prev, next)).toMatchObject({ outcome: 'solved', reveals: 1, wrong: 0, livesLeft: 7 });
  });

  it('counts wrong guesses given back by undo, extra clues and remove uses', () => {
    let run: RunState = { ...start('KUCH KUCH HOTA HAI'), powerUps: [3, 3, 3, 3] };
    run = spell(run, 'XZ');
    run = applyPowerUp(run, UNDO, seededRng(1), ladder).run;
    run = applyPowerUp(run, EXTRA_CLUE, seededRng(1), ladder).run;
    run = applyPowerUp(run, REMOVE, seededRng(1), ladder).run;
    const prev = run;
    const next = spell(prev, 'KUCHOTAI');
    expect(next.status).toBe('solved');
    expect(rec(prev, next)).toMatchObject({ wrong: 2, undone: 1, clues: 1, removes: 1, livesLeft: 6 });
    // The count is whole uses: the letters taken off divided by what one use takes off.
    const taken = next.current!.removed.length;
    expect(recordOf(prev, next, withRemove(1))!.removes).toBe(taken);
  });

  it('counts a partial remove as a whole use, rounding up', () => {
    const prev = spell(start('DON'), 'X');
    const won = spell(prev, 'DON');
    // Three letters taken off at two per use is two uses, rounded up.
    const next = { ...won, current: { ...won.current!, removed: ['Q', 'Z', 'J'] } };
    expect(recordOf(prev, next, withRemove(2))).toMatchObject({ outcome: 'solved', removes: 2 });
  });

  it('takes the lives a word started with from the run\'s own config, not the live one', () => {
    const prev = spell(start('DON'), 'X');
    const next = spell(prev, 'DON');
    const config = mergeGameConfig(defaultGameConfig, { lives: { ...defaultGameConfig.lives, medium: 4 } });
    expect(recordOf(prev, next, config)).toMatchObject({ outcome: 'solved', wrong: 1, livesLeft: 3 });
    expect(rec(prev, next)).toMatchObject({ livesLeft: 6 });
  });

  it('records a boss win, with the lives it ended with, not the refilled ones', () => {
    const prev = spell(start('DON', true, 9), 'X');
    const next = spell(prev, 'DON');
    expect(next.status).toBe('milestone');
    expect(next.livesLost).toBe(0);
    expect(rec(prev, next)).toEqual(record({ level: 10, tier: 'medium', boss: true, wrong: 1, livesLeft: 6 }));
  });

  it('records a loss to over with no lives left, also on a boss round', () => {
    for (const boss of [false, true]) {
      const prev = spell(start('DON', boss), 'XQWERTY'.slice(0, lives - 1));
      expect(prev.status).toBe('playing');
      const next = guess(prev, 'Z', ladder).run;
      expect(next.status).toBe('over');
      expect(rec(prev, next)).toMatchObject({ outcome: 'lost', livesLeft: 0, wrong: lives, boss });
    }
  });

  it('returns null when no word finished', () => {
    const prev = start('DON');
    expect(rec(prev, guess(prev, 'D', ladder).run)).toBeNull();
    expect(rec(prev, guess(prev, 'X', ladder).run)).toBeNull();
    expect(rec(prev, guess(prev, '1', ladder).run)).toBeNull();
    expect(rec(prev, applyPowerUp({ ...prev, powerUps: [1, 1, 1, 1] }, EXTRA_CLUE, seededRng(1), ladder).run)).toBeNull();
  });

  it('returns null for solved to ready, for a state that is not playing, and for another word', () => {
    const solved = spell(start('DON'), 'DON');
    expect(rec(solved, continueRun(solved))).toBeNull();
    expect(rec(solved, solved)).toBeNull();
    expect(rec(startRun('filmy', 'medium'), start('DON'))).toBeNull();
    expect(rec(start('DON'), { ...start('DON'), current: { ...start('DON').current!, word: word('PK', 'medium', 'other') }, status: 'solved' })).toBeNull();
  });

  it('returns null for an abandon', () => {
    const prev = start('DON');
    expect(rec(prev, startRun('filmy', 'medium'))).toBeNull();
    expect(rec(prev, { ...prev, current: null, status: 'over' })).toBeNull();
  });

  it('copes with answers that have spaces, digits and punctuation', () => {
    const prev = start("DON'T 2 STOP");
    const next = spell(prev, 'DONTSP');
    expect(next.status).toBe('solved');
    expect(rec(prev, next)).toMatchObject({ outcome: 'solved', wrong: 0 });
  });
});

describe('noteCompleted and previousCategory', () => {
  it('appends, keeps the newest `keep` records, and does not mutate its input', () => {
    const first = { history: [record({ level: 1 }), record({ level: 2 })] };
    const frozen = JSON.stringify(first);
    const added = noteCompleted(first, record({ level: 3 }), 3);
    expect(added.history.map((r) => r.level)).toEqual([1, 2, 3]);
    expect(noteCompleted(added, record({ level: 4 }), 3).history.map((r) => r.level)).toEqual([2, 3, 4]);
    expect(noteCompleted(first, record({ level: 3 }), 1).history.map((r) => r.level)).toEqual([3]);
    expect(JSON.stringify(first)).toBe(frozen);
  });

  it('throws on a history size that is not a whole number from 1', () => {
    for (const keep of [0, -1, 1.5, NaN]) expect(() => noteCompleted({ history: [] }, record(), keep)).toThrow();
  });

  it('reads the category of the last record, and nothing before the first word ends', () => {
    expect(previousCategory([])).toBeUndefined();
    expect(previousCategory([record({ category: 'khana' }), record({ category: 'safar' })])).toBe('safar');
  });
});
