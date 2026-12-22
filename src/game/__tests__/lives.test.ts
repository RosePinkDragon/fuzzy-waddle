import { lifeMarks, signMarkCount } from '../difficulty';
import { Ladder } from '../milestones';
import { beginWord, continueRun, guess, livesLeft, maxLives, startRun } from '../run';
import { word } from './helpers';

const ladder = new Ladder([
  { crore: 50, hits: 2 },
  { crore: 100, hits: 4 },
]);

describe('lives', () => {
  it('starts each difficulty with the right number of lives', () => {
    expect(maxLives(startRun('filmy', 'easy'))).toBe(9);
    expect(maxLives(startRun('filmy', 'medium'))).toBe(7);
    expect(maxLives(startRun('filmy', 'hard'))).toBe(5);
  });

  it('always draws nine marks: locked first, then used, then live', () => {
    expect(lifeMarks('easy', 0)).toEqual(Array(9).fill('live'));
    expect(lifeMarks('medium', 3)).toEqual([
      'locked', 'locked', 'used', 'used', 'used', 'live', 'live', 'live', 'live',
    ]);
    expect(lifeMarks('hard', 5)).toEqual([...Array(4).fill('locked'), ...Array(5).fill('used')]);
    expect(lifeMarks('hard', 99).filter((m) => m === 'used')).toHaveLength(5);
  });

  it('locks every mark beyond the lives a saved run started with', () => {
    expect(lifeMarks('easy', 2, 6)).toEqual([...Array(3).fill('locked'), 'used', 'used', ...Array(4).fill('live')]);
    expect(lifeMarks('easy', 99, 6).filter((m) => m === 'used')).toHaveLength(6);
    // The same lives as the live rules give the same marks on the nine-mark sign.
    expect(lifeMarks('medium', 3, 7, 9)).toEqual(lifeMarks('medium', 3));
  });

  it('draws seven marks, none locked, for a 7-life run', () => {
    expect(signMarkCount(7)).toBe(7);
    expect(lifeMarks('medium', 0, 7)).toEqual(Array(7).fill('live'));
    expect(lifeMarks('medium', 3, 7)).toEqual([...Array(3).fill('used'), ...Array(4).fill('live')]);
    expect(lifeMarks('medium', 99, 7)).toEqual(Array(7).fill('used'));
    expect(lifeMarks('medium', 7, 7).includes('locked')).toBe(false);
  });

  it('keeps nine marks for every other count and for a challenge (no saved lives)', () => {
    expect(signMarkCount()).toBe(9);
    expect(signMarkCount(9)).toBe(9);
    expect(signMarkCount(5)).toBe(9);
    // A challenge plays its word tier's lives: Easy 9, Medium 7 with 2 locked, Hard 5 with 4 locked.
    expect(lifeMarks('easy', 0)).toHaveLength(9);
    expect(lifeMarks('medium', 0).filter((m) => m === 'locked')).toHaveLength(2);
    expect(lifeMarks('hard', 0).filter((m) => m === 'locked')).toHaveLength(4);
    expect(lifeMarks('hard', 0, 5)).toHaveLength(9);
  });

  it('takes the mark count: lives plus locked marks', () => {
    expect(lifeMarks('medium', 1, 7, 9)).toEqual(['locked', 'locked', 'used', ...Array(6).fill('live')]);
    expect(lifeMarks('medium', 1, 7, 7)).toEqual(['used', ...Array(6).fill('live')]);
    expect(lifeMarks('hard', 2, 5, 5)).toEqual(['used', 'used', 'live', 'live', 'live']);
    expect(lifeMarks('medium', 0, 7, 5)).toHaveLength(5);
  });

  it('loses a life per wrong guess and ignores repeats', () => {
    let run = beginWord(startRun('filmy', 'easy'), word('DON'), false);
    run = guess(run, 'z', ladder).run;
    expect(livesLeft(run)).toBe(8);
    const again = guess(run, 'Z', ladder);
    expect(again.result).toBe('ignored');
    expect(livesLeft(again.run)).toBe(8);
  });

  it('carries lives over from word to word, with two won back for the solve', () => {
    let run = beginWord(startRun('filmy', 'easy'), word('DON'), false);
    for (const l of ['X', 'Q', 'Z', 'D', 'O', 'N']) run = guess(run, l, ladder).run;
    expect(run.status).toBe('solved');
    expect(run.hits).toBe(1);
    // The lives hold through the solved pause.
    expect(livesLeft(run)).toBe(6);
    run = beginWord(continueRun(run), word('PK'), false);
    expect(livesLeft(run)).toBe(8);
  });

  const solvedAfter = (lost: number) => {
    let run = beginWord(startRun('filmy', 'medium'), word('DON'), false);
    for (const l of [...'ABCEFGHIJ'.slice(0, lost), 'D', 'O', 'N']) run = guess(run, l, ladder).run;
    expect(run.status).toBe('solved');
    return run;
  };

  it.each([
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 1],
    [6, 4],
  ])('moving on from a solved word with %i lives lost leaves %i lost', (lost, left) => {
    const next = continueRun(solvedAfter(lost));
    expect(next.status).toBe('ready');
    expect(next.livesLost).toBe(left);
    expect(livesLeft(next)).toBeLessThanOrEqual(7);
  });

  it('wins nothing back on moving on from the milestone screen, which already refilled', () => {
    const milestone = { ...solvedAfter(3), status: 'milestone' as const };
    expect(continueRun(milestone).livesLost).toBe(3);
  });

  it('wins nothing back while a word is being played or after the last life is lost', () => {
    let run = beginWord(startRun('filmy', 'hard'), word('DON'), false);
    run = guess(run, 'A', ladder).run;
    expect(continueRun(run)).toBe(run);
    for (const l of 'BCEF') run = guess(run, l, ladder).run;
    expect(run.status).toBe('over');
    expect(continueRun(run)).toBe(run);
    expect(livesLeft(run)).toBe(0);
  });

  it('ends the run when lives hit 0', () => {
    let run = beginWord(startRun('filmy', 'hard'), word('DON'), false);
    for (const l of 'ABCEF') run = guess(run, l, ladder).run;
    expect(livesLeft(run)).toBe(0);
    expect(run.status).toBe('over');
    expect(guess(run, 'D', ladder).result).toBe('ignored');
  });

  it('ends the run when a boss round is lost', () => {
    let run = { ...startRun('filmy', 'hard'), hits: 1 };
    run = beginWord(run, word('DON'), true);
    for (const l of 'ABCEF') run = guess(run, l, ladder).run;
    expect(run.status).toBe('over');
    expect(run.hits).toBe(1);
  });

  it('refills lives to the difficulty maximum after a boss round', () => {
    let run = { ...startRun('filmy', 'medium'), hits: 1, livesLost: 4 };
    run = beginWord(run, word('PK'), true);
    run = guess(run, 'P', ladder).run;
    run = guess(run, 'K', ladder).run;
    expect(run.status).toBe('milestone');
    expect(run.livesLost).toBe(0);
    expect(livesLeft(run)).toBe(7);
    expect(run.lastClub?.crore).toBe(50);
  });
});
