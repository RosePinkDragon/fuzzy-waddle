/** #201: the Cricket chase score follows the tiles and the lives sign exactly. */
import { chase } from '@/copy/strings';
import { ALL_WORDS } from '@/data/words';

import { isGuessable } from '../answer';
import { chaseScore, sceneFacts, type ChaseScore } from '../chase';
import { lifeMarks } from '../difficulty';
import { applyPowerUp, EXTRA_CLUE, REMOVE, REVEAL, UNDO, type PowerUpSlot } from '../powerUps';
import { seededRng } from '../rng';
import { beginWord, continueRun, guess, startRun, type RunState } from '../run';
import { parseDoc, type SlotDoc } from '../runSnapshot';
import type { Difficulty, Word } from '../types';
import { word } from './helpers';
import { V1_DOCS } from './v1Fixtures';

const start = (answer: string | Word, difficulty: Difficulty = 'medium', isBoss = false) =>
  beginWord(startRun('cricket', difficulty, [9, 9, 9, 9]), typeof answer === 'string' ? word(answer) : answer, isBoss);

const type = (run: RunState, letters: string) => [...letters].reduce((r, l) => guess(r, l).run, run);
const power = (run: RunState, slot: PowerUpSlot) => applyPowerUp(run, slot, seededRng(1)).run;
const score = (run: RunState, config?: Parameters<typeof sceneFacts>[1]) => chaseScore(sceneFacts(run, config)!);

/** Wrong letters for the answers used here. */
const MISSES = 'BCFGHJKMQ';

/** What the board must say, counted from the answer's tiles and the lives sign rather than from `chase.ts`. */
function expected(run: RunState): ChaseScore {
  const { word: w, correct } = run.current!;
  const letters = [...w.answer].filter(isGuessable);
  const open = letters.filter((l) => correct.includes(l)).length;
  const marks = lifeMarks(run.difficulty, run.livesLost);
  const solved = run.status === 'solved' || run.status === 'milestone';
  return {
    runs: 6 * open,
    wickets: marks.filter((m) => m === 'used').length,
    pak: 6 * letters.length - 1,
    need: 6 * (letters.length - open),
    result: solved ? 'won' : marks.includes('live') ? 'chasing' : 'allOut',
  };
}

describe('the chase score', () => {
  it('counts six runs for every open letter tile, repeats included', () => {
    const run = type(start('SUPER OVER'), 'ERBCF');
    expect(score(run)).toEqual({ runs: 24, wickets: 3, pak: 53, need: 30, result: 'chasing' });
  });

  it('matches the tiles and the sign after any order of guesses and power-ups', () => {
    const difficulties: Difficulty[] = ['easy', 'medium', 'hard'];
    const results = new Set<string>();
    for (let seed = 1; seed <= 600; seed++) {
      const rng = seededRng(seed);
      const at = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)];
      let run = start(at(ALL_WORDS), at(difficulties));
      // Stops the moment the word is solved or lost, as the game does.
      while (run.status === 'playing') {
        expect(score(run)).toEqual(expected(run));
        expect(score(run).need === 0).toBe(false);
        run = rng() < 0.2 ? power(run, at([REVEAL, EXTRA_CLUE, UNDO, REMOVE])) : guess(run, at([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'])).run;
      }
      expect(score(run)).toEqual(expected(run));
      expect(score(run).need === 0).toBe(run.status === 'solved');
      results.add(score(run).result);
    }
    expect([...results].sort()).toEqual(['allOut', 'won']);
  });

  it.each<[Difficulty, number]>([
    ['hard', 5],
    ['medium', 7],
    ['easy', 9],
  ])('is all out on the last of the %s lives (%i)', (difficulty, lives) => {
    const almost = type(start('SIXER', difficulty), MISSES.slice(0, lives - 1));
    expect(score(almost)).toMatchObject({ wickets: lives - 1, result: 'chasing' });
    expect(score(type(almost, MISSES[lives - 1]))).toMatchObject({ wickets: lives, runs: 0, need: 30, result: 'allOut' });
  });

  it('scores a reveal like a guess, and a reveal can win', () => {
    const run = power(start('ASHES'), REVEAL);
    expect(score(run)).toEqual(expected(run));
    expect(score(run).runs).toBeGreaterThan(0);
    expect(score(power(type(start('ASHES'), 'ASH'), REVEAL))).toMatchObject({ runs: 30, need: 0, result: 'won' });
  });

  it('gives back a wicket on undo and keeps the runs', () => {
    const run = type(start('SIXER'), 'SBC');
    expect(score(power(run, UNDO))).toEqual({ ...score(run), wickets: 1 });
  });

  it.each([
    ['an extra clue', EXTRA_CLUE],
    ['removed letters', REMOVE],
  ])('does not move on %s', (_name, slot) => {
    const run = type(start('SIXER'), 'SB');
    const after = power(run, slot);
    expect(after).not.toBe(run);
    expect(score(after)).toEqual(score(run));
  });

  it('wins a boss word, and the next word starts with no wickets down', () => {
    const won = type(start('SIXER', 'medium', true), 'BCSIXER');
    expect(won.status).toBe('milestone');
    expect(score(won)).toMatchObject({ runs: 30, need: 0, result: 'won' });
    expect(score(beginWord(continueRun(won), word('SIXER'), false))).toMatchObject({ runs: 0, wickets: 0, need: 30 });
  });

  it('carries wickets to the next word less the lives won back, and starts the runs again', () => {
    const won = type(start('SIXER'), 'BCFSIXER');
    expect(score(won)).toMatchObject({ wickets: 3, result: 'won' });
    expect(score(beginWord(continueRun(won), word('YORKER'), false))).toEqual({
      runs: 0,
      wickets: 1,
      pak: 35,
      need: 36,
      result: 'chasing',
    });
  });

  it('is all out at the lives an old saved run froze, not the live ones', () => {
    // A schema 1 document, edited to have started with 8 lives where easy now has 9.
    const raw = V1_DOCS['easy.playing-powerups'].replace('"lives":{"easy":9', '"lives":{"easy":8');
    const parsed = parseDoc(raw, 'filmy', 'easy') as { ok: true; doc: SlotDoc };
    expect(parsed.ok).toBe(true);
    const { run, rules } = parsed.doc;
    expect(sceneFacts(run, rules.config)).toMatchObject({ maxLives: 8, livesLost: 1 });
    expect(score({ ...run, livesLost: 8 }, rules.config)).toMatchObject({ wickets: 8, result: 'allOut' });
  });

  it.each([
    ['3 IDIOTS', 6],
    ['SHREE 420', 5],
    ["LORD'S", 5],
  ])('never scores a digit or punctuation: %s has %i letters', (answer, letters) => {
    expect(score(start(answer))).toMatchObject({ runs: 0, pak: 6 * letters - 1, need: 6 * letters });
    expect(score(type(start(answer), [...answer].filter(isGuessable).join('')))).toMatchObject({ runs: 6 * letters, need: 0 });
  });

  it('has no facts before there is a word', () => {
    expect(sceneFacts(startRun('cricket', 'medium'))).toBeUndefined();
  });
});

describe('the scoreboard copy', () => {
  it('reads as the approved mockup does', () => {
    const at = score(type(start('SUPER OVER'), 'ERBCF'));
    expect([chase.india, chase.score(at), chase.pakistan(at), chase.need(at)]).toEqual(['IND', '24/3', 'PAK 53', 'NEED 30']);
    expect(chase.boardA11y(at)).toBe('India 24 for 3, need 30 to win. Pakistan made 53.');
    expect(chase.notOutA11y(at)).toBe('Review: not out. India 24 for 3, need 30.');
    expect(chase.allOutA11y(at)).toBe('All out. India 24 for 3. Pakistan win.');
    expect(chase.wonA11y(at)).toBe('India win! 24 for 3.');
  });
});
