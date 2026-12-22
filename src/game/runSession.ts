/**
 * The saved-run reducer: every durable change to a `SlotDoc` as a pure function.
 * A transition returns the whole next document (run, bag, best and terminal
 * outcome together), so persisting it is one write and replaying a stale one
 * is rejected by the store before it gets here.
 *
 * Actions run under the rules the document carries (`doc.rules`), not the live
 * config, so a run started before a balance change finishes under the old rules.
 *
 * Pure TypeScript: randomness, ids and the word bank are injected.
 */
import { noteCompleted, previousCategory, recordOf, tierWeights, type WordRecord } from './adventure';
import { ADVENTURE_RULES, CLASSIC_RULES } from './config';
import { tierForLevel } from './difficulty';
import { applyPowerUp, EXTRA_CLUE, REMOVE, REVEAL, type PowerUpEffect, type PowerUpSlot } from './powerUps';
import {
  RULES_VERSION,
  SCHEMA_VERSION,
  adventureRules,
  classicRules,
  currentRules,
  isSlot,
  ladderOf,
  settleBest,
  type BestScore,
  type SlotDoc,
  type TerminalInfo,
} from './runSnapshot';
import { beginWord, continueRun, guess, startRun, type GuessResult, type RunState } from './run';
import { drawAdventure, drawBoss, drawNext, drawScheduled, emptyBag, startingBag, type BagState } from './shuffleBag';
import type { Difficulty, Rng, RunMode, RunScope, Word } from './types';

/** The word bank, as the session needs it. `data/words` provides the real one. */
export interface Content {
  /** Words a run draws from, for the given word tiers. */
  pool(scope: RunScope, difficulty: Difficulty, tiers: readonly Difficulty[]): Word[];
  byId(id: string): Word | undefined;
}

export interface SessionEnv {
  rng: Rng;
  content: Content;
  newRunId(): string;
}

export type SessionAction =
  | { type: 'guess'; letter: string }
  | { type: 'power'; slot: PowerUpSlot }
  /** After a solve or the milestone screen: draw the next word. */
  | { type: 'continue' }
  /** Give up the run: settles its best and ends it. */
  | { type: 'abandon' }
  /** Abandon any run in progress and start a fresh one, in one step. */
  | { type: 'newRun' };

export type Reduction =
  | { kind: 'changed'; doc: SlotDoc; guess?: GuessResult; effect?: PowerUpEffect }
  /** Nothing to do (wrong stage, locked letter, terminal run). The document is returned as it was. */
  | { kind: 'ignored'; doc: SlotDoc }
  /** A word was needed and the pool has none. The document is returned as it was. */
  | { kind: 'empty'; doc: SlotDoc };

export interface MigrationInfo {
  replacedWordId: string;
  wordId: string;
  cause: 'missing' | 'answer-changed' | 'out-of-pool';
  /** Power-up uses given back because their benefit left with the old word. */
  refunds: { reveal: number; clue: number; remove: number };
}

const clubOf = (doc: Pick<SlotDoc, 'rules'>, hits: number): number | null => ladderOf(doc.rules).reached(hits)?.crore ?? null;

/** True when the run ended with more hits than the best it started with. */
export function isNewBest(doc: Pick<SlotDoc, 'run' | 'bestAtStart'>): boolean {
  return doc.run.hits > 0 && doc.run.hits > (doc.bestAtStart?.hits ?? 0);
}

/**
 * Draws the next word under the saved rules and starts it. Null when the pool is empty. `history` is an
 * Adventure run's finished words (empty for the other modes), whose last record names the category to avoid.
 */
function drawInto(
  run: RunState,
  bag: BagState,
  rules: SlotDoc['rules'],
  env: SessionEnv,
  boss: boolean,
  history: readonly WordRecord[],
): { run: RunState; bag: BagState } | null {
  const pool = env.content.pool(run.theme, run.difficulty, rules.pool);
  if (!pool.length) return null;
  // The level is the hits so far plus one. Keep `drawWord` in scripts/simulate/rules.ts in step with this.
  let drawn: { id: string; bag: BagState };
  switch (rules.draw.kind) {
    case 'bag':
      drawn = boss ? drawBoss(bag, pool, env.rng, rules.config.bossCandidates) : drawNext(bag, pool.map((w) => w.id), env.rng);
      break;
    case 'schedule':
      drawn = boss
        ? drawBoss(bag, pool, env.rng, rules.config.bossCandidates)
        : drawScheduled(bag, pool, env.rng, tierForLevel(rules.draw.steps, run.hits + 1));
      break;
    case 'adventure':
      drawn = drawAdventure(bag, pool, env.rng, {
        boss,
        candidates: rules.config.bossCandidates,
        weights: tierWeights(rules.draw, run.hits + 1, history),
        categories: rules.draw.categories,
        avoid: previousCategory(history),
      });
      break;
    default: {
      const other: never = rules.draw;
      throw new Error(`Unknown draw rule: ${JSON.stringify(other)}`);
    }
  }
  const word = pool.find((w) => w.id === drawn.id)!;
  return { run: beginWord(run, word, boss), bag: drawn.bag };
}

/**
 * A new document with a freshly drawn first word, under the live rules.
 * `mode` is a difficulty, Classic or Adventure. `bag` and `best` are what carries between runs; an
 * Adventure run carries only its best, so it starts from an empty bag and an empty history. Null when the
 * pool is empty and for a pair that is no slot.
 */
export function startDoc(
  theme: RunScope,
  mode: RunMode,
  seed: { bag: BagState; best: BestScore | null; revision?: number },
  env: SessionEnv,
): SlotDoc | null {
  if (!isSlot(theme, mode)) return null;
  const rules = mode === 'adventure' ? adventureRules() : mode === 'classic' ? classicRules() : currentRules(mode);
  const difficulty = mode === 'adventure' ? ADVENTURE_RULES.rules : mode === 'classic' ? CLASSIC_RULES.rules : mode;
  const run = startRun(theme, difficulty, rules.config.startPowerUps);
  let bag = mode === 'adventure' ? emptyBag() : seed.bag;
  if (rules.draw.kind === 'schedule') bag = startingBag(bag, env.content.pool(theme, difficulty, rules.pool), rules.draw.steps);
  const drawn = drawInto(run, bag, rules, env, ladderOf(rules).isBossWord(0), []);
  if (!drawn) return null;
  return {
    schema: SCHEMA_VERSION,
    rulesVersion: RULES_VERSION,
    theme,
    mode,
    difficulty,
    runId: env.newRunId(),
    revision: seed.revision ?? 0,
    rules,
    run: drawn.run,
    bag: drawn.bag,
    best: seed.best,
    bestAtStart: seed.best,
    terminal: null,
    ...(mode === 'adventure' ? { assessment: { history: [] } } : {}),
  };
}

/**
 * The assessment change for an action that took `doc.run` to `next`: one record when that finished the word
 * (a guess or a reveal that solved it, a boss win, a loss), and nothing for every other action. An
 * Adventure run keeps it in the same document as the transition, so a word is counted by one write.
 */
function recorded(doc: SlotDoc, next: RunState): Partial<Pick<SlotDoc, 'assessment'>> {
  const rule = doc.rules.draw;
  if (!doc.assessment || rule.kind !== 'adventure') return {};
  const record = recordOf(doc.run, next, doc.rules.config);
  return record ? { assessment: noteCompleted(doc.assessment, record, rule.keep) } : {};
}

function end(doc: SlotDoc, reason: TerminalInfo['reason'], run: RunState): SlotDoc {
  const club = clubOf(doc, run.hits);
  return {
    ...doc,
    revision: doc.revision + 1,
    run,
    best: settleBest(doc.best, run.hits, club),
    terminal: { reason, hits: run.hits, club },
    ...recorded(doc, run),
  };
}

/** Applies one action. A terminal document accepts only `newRun`. */
export function reduce(doc: SlotDoc, action: SessionAction, env: SessionEnv): Reduction {
  const ignored: Reduction = { kind: 'ignored', doc };
  const { run, rules } = doc;
  const ladder = ladderOf(rules);

  if (action.type === 'newRun') {
    const settled = doc.terminal ? doc.best : settleBest(doc.best, run.hits, clubOf(doc, run.hits));
    const next = startDoc(doc.theme, doc.mode, { bag: doc.bag, best: settled, revision: doc.revision + 1 }, env);
    return next ? { kind: 'changed', doc: next } : { kind: 'empty', doc };
  }
  if (doc.terminal) return ignored;

  switch (action.type) {
    case 'guess': {
      const r = guess(run, action.letter, ladder, rules.config);
      if (r.result === 'ignored') return ignored;
      if (r.run.status === 'over') return { kind: 'changed', doc: end(doc, 'lost', r.run), guess: r.result };
      return { kind: 'changed', doc: { ...doc, revision: doc.revision + 1, run: r.run, ...recorded(doc, r.run) }, guess: r.result };
    }
    case 'power': {
      const r = applyPowerUp(run, action.slot, env.rng, ladder, rules.config, rules.clues);
      if (!r.effect) return ignored;
      return { kind: 'changed', doc: { ...doc, revision: doc.revision + 1, run: r.run, ...recorded(doc, r.run) }, effect: r.effect };
    }
    case 'continue': {
      if (run.status !== 'solved' && run.status !== 'milestone') return ignored;
      const ready = continueRun(run, rules.config);
      const drawn = drawInto(ready, doc.bag, rules, env, ladder.isBossWord(ready.hits), doc.assessment?.history ?? []);
      if (!drawn) return { kind: 'empty', doc };
      return { kind: 'changed', doc: { ...doc, revision: doc.revision + 1, run: drawn.run, bag: drawn.bag } };
    }
    case 'abandon':
      return { kind: 'changed', doc: end(doc, 'abandoned', run) };
    default:
      return ignored;
  }
}

/**
 * Checks the playable word against the current word bank when a saved run is
 * opened. A word that is gone, out of the pool or has a new answer is replaced
 * once (same boss status, same bag rules), with exact refunds for the reveal,
 * clue and remove uses whose benefit left with it. Undo stays spent, because
 * its restored life remains. Earned hits, lives, club and charges are kept.
 *
 * Solved, milestone and finished stages are history of an outcome that was
 * already earned, so they are never replayed, refunded or redrawn here.
 */
export function reconcileContent(
  doc: SlotDoc,
  env: SessionEnv,
): { kind: 'same'; doc: SlotDoc } | { kind: 'migrated'; doc: SlotDoc; migration: MigrationInfo } | { kind: 'empty'; doc: SlotDoc } {
  const play = doc.run.current;
  if (doc.terminal || doc.run.status !== 'playing' || !play) return { kind: 'same', doc };
  const fresh = env.content.byId(play.word.id);
  const pool = env.content.pool(doc.theme, doc.difficulty, doc.rules.pool);
  const inPool = pool.some((w) => w.id === play.word.id);
  const cause: MigrationInfo['cause'] | null = !fresh
    ? 'missing'
    : fresh.answer !== play.word.answer
      ? 'answer-changed'
      : !inPool
        ? 'out-of-pool'
        : null;
  if (!cause) {
    // Same word: pick up edited clue text, keep every effect.
    return { kind: 'same', doc: { ...doc, run: { ...doc.run, current: { ...play, word: fresh! } } } };
  }
  const drawn = drawInto(doc.run, doc.bag, doc.rules, env, play.isBoss, doc.assessment?.history ?? []);
  if (!drawn) return { kind: 'empty', doc };
  const refunds = {
    reveal: play.revealed.length,
    clue: play.cluesRevealed,
    remove: Math.ceil(play.removed.length / doc.rules.config.removeWrongCount),
  };
  const powerUps = [...doc.run.powerUps];
  powerUps[REVEAL] += refunds.reveal;
  powerUps[EXTRA_CLUE] += refunds.clue;
  powerUps[REMOVE] += refunds.remove;
  return {
    kind: 'migrated',
    doc: { ...doc, revision: doc.revision + 1, run: { ...drawn.run, powerUps }, bag: drawn.bag },
    migration: { replacedWordId: play.word.id, wordId: drawn.run.current!.word.id, cause, refunds },
  };
}
