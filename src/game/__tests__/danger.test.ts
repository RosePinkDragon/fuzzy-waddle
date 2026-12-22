import { currentRules } from '../runSnapshot';
import { dangerStage, livesBeat, type DangerStage } from '../danger';
import { applyPowerUp, REVEAL, UNDO } from '../powerUps';
import { beginWord, continueRun, guess, livesLeft, startRun, type RunState } from '../run';
import type { Difficulty } from '../types';
import { word } from './helpers';

/** The stage for 0 to 9 lives left, per max. */
const STAGES: Record<number, DangerStage[]> = {
  5: ['out', 'lastLife', 'danger', 'danger', 'uneasy', 'calm', 'calm', 'calm', 'calm', 'calm'],
  7: ['out', 'lastLife', 'danger', 'danger', 'uneasy', 'uneasy', 'calm', 'calm', 'calm', 'calm'],
  9: ['out', 'lastLife', 'danger', 'danger', 'uneasy', 'uneasy', 'calm', 'calm', 'calm', 'calm'],
};

describe('dangerStage', () => {
  it.each([5, 7, 9])('covers 0 to 9 lives left out of %i', (max) => {
    expect(Array.from({ length: 10 }, (_, lives) => dangerStage(lives, max))).toEqual(STAGES[max]);
  });
});

/** Presses `count` letters that aren't in the answer. */
function miss(run: RunState, count: number): RunState {
  const wrong = [...'BCFJQVWXZ'].filter((l) => !run.current!.word.answer.includes(l) && !run.current!.wrong.includes(l));
  return wrong.slice(0, count).reduce((r, l) => guess(r, l).run, run);
}

const fresh = (difficulty: Difficulty = 'medium', isBoss = false, answer = 'SHOLAY') =>
  beginWord(startRun('filmy', difficulty), word(answer), isBoss);

/** A run on SHOLAY with `lives` left. */
function at(lives: number, difficulty: Difficulty = 'medium', isBoss = false): RunState {
  const run = fresh(difficulty, isBoss);
  return miss(run, livesLeft(run) - lives);
}

/** Guesses each letter in turn. */
const type = (run: RunState, letters: string) => [...letters].reduce((r, l) => guess(r, l).run, run);

/** The beat of one wrong guess. */
const missBeat = (run: RunState) => livesBeat(run, miss(run, 1));

describe('livesBeat', () => {
  it('fires lastLife on the drop from two lives to one, and only there', () => {
    expect(missBeat(at(3))).toBeNull();
    expect(missBeat(at(2))).toBe('lastLife');
    expect(missBeat(at(2, 'hard'))).toBe('lastLife');
    expect(missBeat(at(2, 'medium', true))).toBe('lastLife');
  });

  it('fires fail when the last life goes, on a boss round too', () => {
    expect(missBeat(at(1))).toBe('fail');
    expect(missBeat(at(1, 'medium', true))).toBe('fail');
  });

  it('fires relief when Undo gives a life back, from the last life too', () => {
    for (const lives of [1, 4]) {
      const run = at(lives);
      expect(livesBeat(run, applyPowerUp(run, UNDO, () => 0).run)).toBe('relief');
    }
  });

  it('is silent for a right guess, an ignored one and a power-up that keeps lives', () => {
    const run = at(1);
    expect(livesBeat(run, guess(run, 'S').run)).toBeNull();
    expect(livesBeat(run, run)).toBeNull();
    expect(livesBeat(run, applyPowerUp(run, REVEAL, () => 0).run)).toBeNull();
  });

  it('is silent for a boss win, though it refills the lives', () => {
    const beforeLast = type(at(1, 'medium', true), 'SHOLA');
    const won = type(beforeLast, 'Y');
    expect(won.status).toBe('milestone');
    expect(livesLeft(won)).toBe(7);
    expect(livesBeat(beforeLast, won)).toBeNull();
  });

  it('is silent for continuing a solved word (lives won back) and for the next word', () => {
    const solved = type(at(1), 'SHOLAY');
    const ready = continueRun(solved);
    expect(livesLeft(ready)).toBe(3);
    expect(livesBeat(solved, ready)).toBeNull();
    expect(livesBeat(at(1), beginWord(ready, word('DON'), false))).toBeNull();
  });

  it('is silent for a run that was already over', () => {
    const over = miss(at(1), 1);
    expect(livesBeat(over, over)).toBeNull();
  });

  it('counts lives by the rules it is given, not the live ones', () => {
    const { config } = currentRules('medium');
    const five = { ...config, lives: { ...config.lives, medium: 5 } };
    const run = miss(fresh(), 3);
    expect(livesBeat(run, miss(run, 1), five)).toBe('lastLife');
    expect(livesBeat(run, miss(run, 1))).toBeNull();
  });
});
