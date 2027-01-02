import { ADVENTURE_RULES, CLASSIC_RULES } from '../config';
import {
  adventureDrawOptions,
  categoryScore,
  gradeOf,
  keepsCoverage,
  noteCompleted,
  owedCategories,
  pickCategory,
  pickTier,
  previousCategory,
  recordOf,
  runScore,
  tierWeights,
  type AdaptiveRule,
  type AdventureDraw,
  type CategoryWeights,
  type Grade,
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
/** The rule with the live adaptive numbers (#31), whatever the live switch says. */
const adaptive: AdaptiveRule = {
  kind: 'adaptive',
  window: ADVENTURE_RULES.adaptive.window,
  grading: ADVENTURE_RULES.adaptive.grading,
  bands: ADVENTURE_RULES.adaptive.bands,
};
const adaptiveDraw: AdventureDraw = { ...rule, after: adaptive };
const only = (tier: Difficulty): TierWeights => ({ easy: 0, medium: 0, hard: 0, [tier]: 1 });
const ladder = new Ladder([{ crore: 50, hits: 10 }, { crore: 100, hits: 20 }]);

describe('ADVENTURE_RULES', () => {
  it('calibrates levels 1-10 on easy words only, favours the familiar categories and plays Medium rules', () => {
    expect(ADVENTURE_RULES.calibration).toEqual({ levels: 10, weights: { easy: 1, medium: 0, hard: 0 } });
    expect(ADVENTURE_RULES.categories).toEqual({ filmy: 35, cricket: 30, khana: 15, safar: 12, tyohar: 8 });
    expect(ADVENTURE_RULES.rules).toBe('medium');
    expect(ADVENTURE_RULES.keep).toBe(20);
  });

  it('has the adaptive numbers of the game design (#31), switched on', () => {
    const odds = (easy: number, medium: number, hard: number) => ({ easy, medium, hard });
    const rows = (...w: ReturnType<typeof odds>[]) => [0.2, 0.5, 0.85].map((score, i) => ({ score, weights: w[i] }));
    expect(ADVENTURE_RULES.adaptive).toEqual({
      enabled: true,
      window: 5,
      grading: { points: { clean: 1, okay: 0.5, struggled: 0 }, cleanMaxWrong: 1, okayMaxWrong: 3, okayMaxHelps: 1, struggledMaxLives: 2 },
      bands: [
        { from: 1, rows: rows(odds(70, 30, 0), odds(30, 70, 0), odds(0, 80, 20)) },
        { from: 21, rows: rows(odds(70, 30, 0), odds(20, 60, 20), odds(0, 40, 60)) },
      ],
    });
  });

  it('turns medium at level 11 and hard at 21, the same timing as Classic', () => {
    expect(ADVENTURE_RULES.schedule).toEqual([
      { from: 1, tier: 'easy' },
      { from: 11, tier: 'medium' },
      { from: 21, tier: 'hard' },
    ]);
    expect(CLASSIC_RULES.schedule).toEqual([
      { from: 1, tier: 'easy' },
      { from: 11, tier: 'medium' },
      { from: 21, tier: 'hard' },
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

describe('gradeOf', () => {
  const grade = (over: Partial<WordRecord>) => gradeOf(record(over), adaptive.grading);

  it.each<[string, Partial<WordRecord>, Grade]>([
    ['no wrong guess and no help', {}, 'clean'],
    ['one wrong guess', { wrong: 1, livesLeft: 6 }, 'clean'],
    ['two wrong guesses', { wrong: 2, livesLeft: 5 }, 'okay'],
    ['three wrong guesses', { wrong: 3, livesLeft: 4 }, 'okay'],
    ['four wrong guesses', { wrong: 4 }, 'struggled'],
    ['one reveal', { reveals: 1 }, 'okay'],
    ['one extra clue', { clues: 1 }, 'okay'],
    ['one remove', { removes: 1 }, 'okay'],
    ['two helps of different kinds', { reveals: 1, clues: 1 }, 'struggled'],
    ['an undo: one help, and its wrong guess still counts', { wrong: 1, undone: 1 }, 'okay'],
    ['an undo and a remove', { wrong: 1, undone: 1, removes: 1 }, 'struggled'],
    ['three lives left', { livesLeft: 3 }, 'clean'],
    ['one wrong guess and no help, but two lives left', { wrong: 1, livesLeft: 2 }, 'struggled'],
    ['a loss', { outcome: 'lost', wrong: 7, livesLeft: 0 }, 'struggled'],
  ])('%s', (_name, over, expected) => {
    expect(grade(over)).toBe(expected);
  });
});

/** One record of each grade. */
const CLEAN = () => record();
const OKAY = () => record({ wrong: 2 });
const BAD = () => record({ wrong: 5 });

describe('runScore', () => {
  it('averages the newest 5 words, boss words included', () => {
    expect(runScore([CLEAN(), CLEAN(), OKAY(), BAD(), BAD()], adaptive)).toBe(0.5);
    expect(runScore([...Array(5).fill(BAD()), ...Array(5).fill(CLEAN())], adaptive)).toBe(1);
    expect(runScore([CLEAN(), CLEAN(), CLEAN(), CLEAN(), record({ wrong: 5, boss: true })], adaptive)).toBe(0.8);
  });

  it('counts a missing word as okay, so an empty or short history is near the middle', () => {
    expect(runScore([], adaptive)).toBe(0.5);
    expect(runScore([CLEAN()], adaptive)).toBe(0.6);
    expect(runScore([BAD()], adaptive)).toBe(0.4);
  });

  it('moves by at most 0.2 when one word finishes, from any history', () => {
    const rng = seededRng(3);
    const pick = () => [CLEAN, OKAY, BAD][Math.floor(rng() * 3)]();
    let history: WordRecord[] = [];
    for (let i = 0; i < 500; i += 1) {
      const before = runScore(history, adaptive);
      history = [...history, pick()].slice(-20);
      expect(Math.abs(runScore(history, adaptive) - before)).toBeLessThanOrEqual(0.2 + 1e-9);
    }
  });
});

describe('tierWeights with the adaptive rule (#31)', () => {
  const at = (level: number, history: WordRecord[]) => tierWeights(adaptiveDraw, level, history);
  const odds = (easy: number, medium: number, hard: number) => ({ easy, medium, hard });
  const close = (actual: TierWeights, expected: TierWeights) =>
    (['easy', 'medium', 'hard'] as const).forEach((tier) => expect(actual[tier]).toBeCloseTo(expected[tier], 9));
  const five = (...records: (() => WordRecord)[]) => records.map((r) => r());

  const struggling = five(BAD, BAD, BAD, BAD, BAD);
  const steady = five(CLEAN, CLEAN, OKAY, BAD, BAD);
  const flying = five(CLEAN, CLEAN, CLEAN, CLEAN, CLEAN);

  it('keeps levels 1-10 easy whatever the grades', () => {
    for (const history of [[], struggling, flying]) {
      for (let level = 1; level <= 10; level += 1) expect(at(level, history)).toEqual(only('easy'));
    }
  });

  it('gives each of the odds rows for levels 11-20 and from 21', () => {
    for (const level of [11, 20]) {
      expect(at(level, struggling)).toEqual(odds(70, 30, 0));
      expect(at(level, steady)).toEqual(odds(30, 70, 0));
      expect(at(level, flying)).toEqual(odds(0, 80, 20));
    }
    for (const level of [21, 500]) {
      expect(at(level, struggling)).toEqual(odds(70, 30, 0));
      expect(at(level, steady)).toEqual(odds(20, 60, 20));
      expect(at(level, flying)).toEqual(odds(0, 40, 60));
    }
  });

  it('blends in a straight line between rows, and holds the end rows beyond them', () => {
    close(at(11, five(CLEAN, BAD, BAD, BAD, BAD)), odds(70, 30, 0)); // 0.2
    close(at(11, five(CLEAN, OKAY, BAD, BAD, BAD)), odds(70 - 40 / 3, 30 + 40 / 3, 0)); // 0.3
    close(at(11, five(CLEAN, CLEAN, CLEAN, BAD, BAD)), odds(30 - (30 * 2) / 7, 70 + (10 * 2) / 7, (20 * 2) / 7)); // 0.6
    close(at(21, five(CLEAN, CLEAN, CLEAN, OKAY, BAD)), odds(20 - (20 * 4) / 7, 60 - (20 * 4) / 7, 20 + (40 * 4) / 7)); // 0.7
    expect(at(11, five(CLEAN, CLEAN, CLEAN, CLEAN, OKAY))).toEqual(odds(0, 80, 20)); // 0.9
    expect(at(11, five(OKAY, BAD, BAD, BAD, BAD))).toEqual(odds(70, 30, 0)); // 0.1
  });

  it('gives hard no weight in levels 11-20 at a score of 0.5 or below', () => {
    for (let good = 0; good <= 2; good += 1) {
      const history = Array.from({ length: 5 }, (_, i) => (i < good ? CLEAN() : i < good + 1 ? OKAY() : BAD()));
      expect(at(15, history).hard).toBe(0);
    }
    expect(at(15, steady).hard).toBe(0);
  });

  it('shifts step by step from a strong stretch to a weak one', () => {
    let history = flying;
    const hard = [at(21, history).hard];
    for (let i = 0; i < 5; i += 1) {
      history = [...history, BAD()];
      hard.push(at(21, history).hard);
    }
    expect(hard[0]).toBe(60);
    expect(hard[5]).toBe(0);
    hard.slice(1).forEach((h, i) => {
      expect(h).toBeLessThan(hard[i] + 1e-9);
      expect(hard[i] - h).toBeLessThan(25);
    });
  });

  it('returns a copy of a row, and the same answer for the same history', () => {
    const weights = at(11, flying);
    expect(weights).not.toBe(adaptive.bands[0].rows[2].weights);
    expect(at(11, flying)).toEqual(weights);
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

describe('steering by category (#243)', () => {
  const { enabled, keep, ...byCategory } = ADVENTURE_RULES.byCategory;
  const categories = ADVENTURE_RULES.categories;
  const steered: AdventureDraw = { ...adaptiveDraw, keep, categories, byCategory };
  const clean = (category: CategoryId) => record({ category });
  const okay = (category: CategoryId) => record({ category, wrong: 2 });
  const struggled = (category: CategoryId) => record({ category, wrong: 4 });
  // Run score 0.5 (steady): khana is weak, filmy strong, safar has one word only.
  const history = [struggled('khana'), struggled('khana'), clean('filmy'), clean('filmy'), okay('safar')];
  const roundTo1 = (w: TierWeights) => [w.easy, w.medium, w.hard].map((x) => Math.round(x * 10) / 10);

  it('has the numbers of the game design, switched on', () => {
    expect(ADVENTURE_RULES.byCategory).toEqual({
      enabled: true,
      keep: 60,
      coverage: [{ each: 1, by: 9 }, { each: 2, by: 19 }],
      minWords: 2,
      window: 3,
      weak: { maxScore: 0.34, lean: -0.3, share: 0.7 },
      strong: { minScore: 0.75, lean: 0.1, share: 1.15 },
    });
    expect(enabled).toBe(true);
    expect(keep).toBeLessThanOrEqual(100);
  });

  it('scores a category from its newest 3 words, and not before it has 2', () => {
    const score = (words: WordRecord[]) => categoryScore(words, 'khana', byCategory, adaptive.grading);
    expect(score([])).toBeNull();
    expect(score([struggled('khana'), struggled('filmy'), struggled('filmy')])).toBeNull();
    expect(score([okay('khana'), struggled('khana')])).toBe(0.25);
    expect(score([clean('khana'), clean('filmy'), okay('khana')])).toBe(0.75);
    expect(score([struggled('khana'), clean('khana'), clean('khana'), okay('khana')])).toBeCloseTo(2.5 / 3);
    expect(score([clean('khana'), { ...struggled('khana'), boss: true }, struggled('khana')])).toBeCloseTo(1 / 3);
  });

  it('changes nothing for a category with one finished word', () => {
    for (const first of [struggled('khana'), clean('khana')]) {
      const options = adventureDrawOptions(steered, 12, [first]);
      expect(options.categories).toEqual(categories);
      for (const tiers of Object.values(options.byCategory!.tiers)) expect(tiers).toEqual(tierWeights(steered, 12, [first]));
    }
  });

  it('leans a weak category easier and rarer, and a strong one harder and more often', () => {
    const options = adventureDrawOptions(steered, 11, history);
    expect(runScore(history, adaptive)).toBe(0.5);
    expect(options.categories).toEqual({ ...categories, khana: 15 * 0.7, filmy: 35 * 1.15 });
    expect(roundTo1(options.byCategory!.tiers.khana)).toEqual([70, 30, 0]);
    expect(roundTo1(options.byCategory!.tiers.filmy)).toEqual([21.4, 72.9, 5.7]);
    expect(roundTo1(options.byCategory!.tiers.safar)).toEqual([30, 70, 0]);
  });

  it('treats a score at the limits as weak or strong, and one between them as neither', () => {
    const shareOf = (...words: WordRecord[]) => adventureDrawOptions(steered, 12, words).categories!.cricket / categories.cricket;
    expect(shareOf(okay('cricket'), okay('cricket'), struggled('cricket'))).toBeCloseTo(0.7); // 0.33
    expect(shareOf(okay('cricket'), okay('cricket'))).toBe(1);
    expect(shareOf(clean('cricket'), okay('cricket'))).toBeCloseTo(1.15); // 0.75
    expect(shareOf(clean('cricket'), struggled('cricket'))).toBe(1);
  });

  it('keeps levels 1-10 easy while the share still moves', () => {
    for (let level = 1; level <= 10; level += 1) {
      const options = adventureDrawOptions(steered, level, history);
      for (const tiers of Object.values(options.byCategory!.tiers)) expect(tiers).toEqual(only('easy'));
      expect(options.categories!.khana).toBeCloseTo(15 * 0.7);
    }
  });

  it('stops at the end rows, and never takes a category out', () => {
    const lost = Array.from({ length: 6 }, (_, i) => struggled(i % 2 ? 'khana' : 'filmy'));
    const options = adventureDrawOptions(steered, 30, lost);
    expect(options.byCategory!.tiers.khana).toEqual(steered.after.kind === 'adaptive' && steered.after.bands[1].rows[0].weights);
    for (const weight of Object.values(options.categories!)) expect(weight).toBeGreaterThan(0);
  });

  it('leaves a run without the rule as it was', () => {
    expect(adventureDrawOptions({ ...adaptiveDraw, categories }, 12, history)).toEqual({
      weights: tierWeights(adaptiveDraw, 12, history),
      categories,
      avoid: 'safar',
    });
  });

  it('owes each category its missing words for every target still open', () => {
    const seen = [clean('filmy'), clean('khana'), clean('filmy')];
    const needs = owedCategories(byCategory.coverage, 4, seen, categories);
    expect(needs).toEqual([
      { left: 6, owed: { filmy: 0, cricket: 1, khana: 0, safar: 1, tyohar: 1 } },
      { left: 16, owed: { filmy: 0, cricket: 2, khana: 1, safar: 2, tyohar: 2 } },
    ]);
    expect(owedCategories(byCategory.coverage, 9, seen, categories).map((n) => n.left)).toEqual([1, 11]);
    expect(owedCategories(byCategory.coverage, 10, seen, categories).map((n) => n.left)).toEqual([10]);
    expect(owedCategories(byCategory.coverage, 20, seen, categories)).toEqual([]);
    expect(owedCategories(byCategory.coverage, 4, seen, { ...categories, tyohar: 0 })[0].owed.tyohar).toBe(0);
  });

  it('forces an owed category only when the levels left are just enough, with no category twice in a row', () => {
    const one = { left: 1, owed: { tyohar: 1 } };
    expect([keepsCoverage(one, 'tyohar'), keepsCoverage(one, 'filmy')]).toEqual([true, false]);
    expect(keepsCoverage({ left: 2, owed: { tyohar: 1 } }, 'filmy')).toBe(true);
    // One more tyohar word would be owed after this one, with no room for a gap before it.
    expect(keepsCoverage({ left: 2, owed: { tyohar: 2 } }, 'tyohar')).toBe(false);
    // Two words of one category need a word between them: with 3 levels left, one must go now.
    expect(keepsCoverage({ left: 3, owed: { tyohar: 2 } }, 'filmy')).toBe(false);
    expect(keepsCoverage({ left: 3, owed: { tyohar: 2 } }, 'tyohar')).toBe(true);
    expect(keepsCoverage({ left: 4, owed: { tyohar: 2 } }, 'filmy')).toBe(true);
    // Taking one of tyohar's here would leave khana's two with no gap between them.
    expect(keepsCoverage({ left: 3, owed: { khana: 2, tyohar: 1 } }, 'tyohar')).toBe(false);
    expect(keepsCoverage({ left: 3, owed: { khana: 2, tyohar: 1 } }, 'khana')).toBe(true);
  });
});
