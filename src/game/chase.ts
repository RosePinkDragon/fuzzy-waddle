/**
 * The Cricket chase (#127): India bats and chases the word. Every number on the board comes from what the
 * tiles and the lives sign already show, so it can't disagree with the game or give the answer away. Scenes
 * get these counts, never the word (no answer in scene art).
 */
import { isSolved, tokenize } from './answer';
import { CHASE_RUNS_PER_LETTER } from './config';
import { defaultGameConfig, type GameConfig } from './gameConfig';
import { livesLeft, maxLives, type RunState } from './run';

/** The plain numbers about the word on screen that a scene may draw from. */
export interface SceneFacts {
  /** Letter tiles showing their letter. Digits and punctuation are not letter tiles. */
  openTiles: number;
  totalTiles: number;
  /** Max lives less the lives left, so it always agrees with the lives sign. */
  livesLost: number;
  maxLives: number;
  solved: boolean;
}

export interface ChaseScore {
  /** India's runs. */
  runs: number;
  /** India's wickets down. */
  wickets: number;
  /** What Pakistan made: one run less than India gets by opening every tile. */
  pak: number;
  /** Runs India still needs to win; 0 only once the word is solved. */
  need: number;
  result: 'chasing' | 'won' | 'allOut';
}

/**
 * The facts for the word on screen, or undefined before there is one. `config` is the rules the run plays
 * by: a saved run passes its own, a challenge none.
 */
export function sceneFacts(run: RunState, config: GameConfig = defaultGameConfig): SceneFacts | undefined {
  const play = run.current;
  if (!play) return undefined;
  const tiles = tokenize(play.word.answer)
    .flat()
    .filter((t) => !t.auto);
  const max = maxLives(run, config);
  return {
    openTiles: tiles.filter((t) => play.correct.includes(t.ch)).length,
    totalTiles: tiles.length,
    livesLost: max - livesLeft(run, config),
    maxLives: max,
    solved: isSolved(play.word.answer, play.correct),
  };
}

export function chaseScore({ openTiles, totalTiles, livesLost, maxLives, solved }: SceneFacts): ChaseScore {
  const runs = openTiles * CHASE_RUNS_PER_LETTER;
  const toWin = totalTiles * CHASE_RUNS_PER_LETTER;
  return {
    runs,
    wickets: livesLost,
    pak: toWin - 1,
    need: toWin - runs,
    result: solved ? 'won' : livesLost >= maxLives ? 'allOut' : 'chasing',
  };
}
