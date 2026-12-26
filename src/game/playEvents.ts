/**
 * What anonymous play data is (#264): game facts only. No name, typed text, link or run id, and a
 * challenge's word is never part of its events. `lib/analytics.ts` sends them.
 *
 * Pure TypeScript.
 */
import { recordOf } from './adventure';
import { levelOf } from './run';
import type { SlotDoc, TerminalReason } from './runSnapshot';
import type { CategoryId, Difficulty, RunMode, RunScope } from './types';

export type PlayEvent =
  | { name: 'game_started'; facts: { mode: RunMode; category: RunScope } }
  | {
      name: 'word_finished';
      facts: {
        mode: RunMode;
        word_id: string;
        category: CategoryId;
        difficulty: Difficulty;
        boss: boolean;
        level: number;
        won: boolean;
        wrong: number;
        undone: number;
        reveals: number;
        clues: number;
        removes: number;
      };
    }
  | { name: 'run_ended'; facts: { mode: RunMode; category: RunScope; outcome: TerminalReason; level: number; hits: number } }
  | { name: 'challenge_sent' | 'challenge_opened'; facts: { category: CategoryId } };

function runEnded({ mode, theme, run }: SlotDoc, outcome: TerminalReason): PlayEvent {
  return { name: 'run_ended', facts: { mode, category: theme, outcome, level: levelOf(run), hits: run.hits } };
}

/**
 * The events for one saved transition of a slot. `before` is null when there was no run to act on.
 * A different run id means a new run started, which gives up an unfinished one.
 */
export function runEvents(before: SlotDoc | null, after: SlotDoc): PlayEvent[] {
  const events: PlayEvent[] = [];
  if (!before || before.runId !== after.runId) {
    if (before && !before.terminal) events.push(runEnded(before, 'abandoned'));
    events.push({ name: 'game_started', facts: { mode: after.mode, category: after.theme } });
    return events;
  }
  const record = recordOf(before.run, after.run, after.rules.config);
  if (record) {
    const { category, tier, boss, level, outcome, wrong, undone, reveals, clues, removes } = record;
    events.push({
      name: 'word_finished',
      facts: {
        mode: after.mode,
        word_id: after.run.current!.word.id,
        category,
        difficulty: tier,
        boss,
        level,
        won: outcome === 'solved',
        wrong,
        undone,
        reveals,
        clues,
        removes,
      },
    });
  }
  if (!before.terminal && after.terminal) events.push(runEnded(after, after.terminal.reason));
  return events;
}
