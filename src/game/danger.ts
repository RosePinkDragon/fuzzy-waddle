/**
 * How much danger a run is in, and which beat a player's action earns. Presentation only: nothing here
 * changes lives, and neither function reads the answer, so a stage can't hint at it.
 */
import { DANGER_STAGES } from './config';
import { defaultGameConfig, type GameConfig } from './gameConfig';
import { livesLeft, type RunState } from './run';

export type DangerStage = 'calm' | 'uneasy' | 'danger' | 'lastLife' | 'out';

/**
 * The stage for `lives` left out of a run's `max`. A saved run's max comes from its own rules
 * (`doc.rules`), a challenge's from its word's tier.
 */
export function dangerStage(lives: number, max: number): DangerStage {
  if (lives <= 0) return 'out';
  if (lives >= max || lives >= DANGER_STAGES.calm) return 'calm';
  if (lives >= DANGER_STAGES.uneasy) return 'uneasy';
  return lives >= DANGER_STAGES.danger ? 'danger' : 'lastLife';
}

/** `lastLife`: just dropped to one life. `relief`: lives won back on this word. `fail`: the last one went. */
export type LivesBeat = 'lastLife' | 'relief' | 'fail';

/**
 * The beat for one action (a guess or a power-up) that took the run from `prev` to `next`, or null.
 * Call it only for an action the player took, never to compare two renders: opening, resuming,
 * continuing, a boss refill and a replaced word have no beat. `config` is the rules the run plays by.
 */
export function livesBeat(prev: RunState, next: RunState, config: GameConfig = defaultGameConfig): LivesBeat | null {
  if (prev.status !== 'playing' || !prev.current || prev.current.word.id !== next.current?.word.id) return null;
  if (next.status === 'over') return 'fail';
  // A boss win refills every life; its milestone screen is the relief.
  if (next.status !== 'playing') return null;
  const before = livesLeft(prev, config);
  const after = livesLeft(next, config);
  if (after > before) return 'relief';
  return after === 1 && before > 1 ? 'lastLife' : null;
}
