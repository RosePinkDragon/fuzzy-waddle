import { CLASSIC_RULES, LIVES_MARKS } from '../config';
import { nearestTiers, poolDifficulties, rulesFor, tierForLevel, visibleClues } from '../difficulty';
import type { Difficulty, TierStep } from '../types';

describe('difficulty rules', () => {
  it.each<[Difficulty, number, number]>([
    ['easy', 9, 0],
    ['medium', 7, 2],
    ['hard', 5, 4],
  ])('%s has %i lives and %i pre-locked marks', (d, lives, locked) => {
    expect(rulesFor(d).lives).toBe(lives);
    expect(rulesFor(d).locked).toBe(locked);
    expect(lives + locked).toBe(LIVES_MARKS);
  });

  it('uses the right word pools', () => {
    expect(poolDifficulties('easy')).toEqual(['easy']);
    expect(poolDifficulties('medium')).toEqual(['easy', 'medium']);
    expect(poolDifficulties('hard')).toEqual(['medium', 'hard']);
  });

  it('Easy shows chips and the clue line; the extra clue is unlocked by slot 2', () => {
    expect(visibleClues('easy', 0)).toEqual({ chips: true, clue: true, extraClue: false, locked: ['extraClue'] });
    expect(visibleClues('easy', 1)).toMatchObject({ extraClue: true, locked: [] });
  });

  it('Medium shows the clue line only', () => {
    expect(visibleClues('medium', 0)).toEqual({ chips: false, clue: true, extraClue: false, locked: ['extraClue'] });
  });

  it('Hard locks the clue; slot 2 unlocks the clue first, then the extra clue', () => {
    expect(visibleClues('hard', 0)).toEqual({ chips: false, clue: false, extraClue: false, locked: ['clue', 'extraClue'] });
    expect(visibleClues('hard', 1)).toMatchObject({ clue: true, extraClue: false, locked: ['extraClue'] });
    expect(visibleClues('hard', 2)).toMatchObject({ clue: true, extraClue: true, locked: [] });
  });
});

describe('tierForLevel', () => {
  const classic = CLASSIC_RULES.schedule;

  it.each<[number, Difficulty]>([
    [1, 'easy'],
    [10, 'easy'],
    [11, 'medium'],
    [20, 'medium'],
    [21, 'hard'],
    [22, 'hard'],
    [1000, 'hard'],
  ])('level %i of the Classic schedule is %s', (level, tier) => {
    expect(tierForLevel(classic, level)).toBe(tier);
  });

  it('reads the steps it is given, not the live config', () => {
    const one: TierStep[] = [{ from: 1, tier: 'hard' }];
    expect(tierForLevel(one, 1)).toBe('hard');
    expect(tierForLevel(one, 99)).toBe('hard');
    const other: TierStep[] = [
      { from: 1, tier: 'medium' },
      { from: 3, tier: 'easy' },
    ];
    expect([1, 2, 3, 4].map((l) => tierForLevel(other, l))).toEqual(['medium', 'medium', 'easy', 'easy']);
  });

  it('throws for a level that is not a whole number from 1', () => {
    for (const level of [0, -1, 1.5, NaN, Infinity]) expect(() => tierForLevel(classic, level)).toThrow();
  });

  it('throws when no step starts at or before the level', () => {
    expect(() => tierForLevel([{ from: 3, tier: 'easy' }], 2)).toThrow();
    expect(() => tierForLevel([], 1)).toThrow();
  });

  it('puts the Classic schedule on Medium rules and starts it at level 1', () => {
    expect(CLASSIC_RULES.rules).toBe('medium');
    expect(CLASSIC_RULES.schedule[0].from).toBe(1);
  });
});

describe('nearestTiers', () => {
  it.each<[Difficulty, Difficulty[]]>([
    ['easy', ['easy', 'medium', 'hard']],
    ['medium', ['medium', 'easy', 'hard']],
    ['hard', ['hard', 'medium', 'easy']],
  ])('%s falls back in the order %j, a tie going to the easier tier', (tier, order) => {
    expect(nearestTiers(tier)).toEqual(order);
  });
});
