/**
 * Plays the same seeded Adventure run through the simulator's loop and through the real `reduce`, feeding
 * `reduce` the exact actions the simulated player and policy chose. The drawn words and every word record
 * (lives left included) must match, so the simulator's history is what a real run would keep.
 */
import * as adventure from '@/game/adventure';
import { poolFor, wordById } from '@/data/words';
import { seededRng } from '@/game/rng';
import { reduce, startDoc, type SessionAction } from '@/game/runSession';
import { adventureRules } from '@/game/runSnapshot';
import { emptyBag } from '@/game/shuffleBag';
import type { Rng } from '@/game/types';

import { letterOrder, POLICIES, presetPlayer, type Player, type Policy, type PresetName } from '../players';
import { bindRules, loadConfig, makePool } from '../rules';
import { mixSeed, simulateRun, STREAM } from '../simulate';

const saved = adventureRules();
/** Both later rules (#31), whatever the live switch says. */
const drawOf = (adaptive: boolean) => {
  const rule = adventureRules(undefined, adaptive).draw;
  if (rule.kind !== 'adventure') throw new Error('not an Adventure rule');
  return rule;
};
const words = poolFor('adventure', 'medium', saved.pool);
const pool = makePool(words);
const loaded = loadConfig({});
if (!loaded.ok) throw new Error(loaded.errors.join('; '));
const rules = bindRules(loaded.config);

const cases: ['schedule' | 'adaptive', number, number, PresetName, 'greedy' | 'save-for-boss' | 'none'][] = [];
for (const rule of ['schedule', 'adaptive'] as const) {
  for (const seed of [1, 7, 42]) {
    for (const runIndex of [0, 3]) {
      for (const preset of ['casual', 'skilled'] as const) for (const policy of ['greedy', 'save-for-boss', 'none'] as const) cases.push([rule, seed, runIndex, preset, policy]);
    }
  }
}

describe('the simulator\'s Adventure loop against the real reduce', () => {
  it.each(cases)('%s: seed %s, run %s, %s player, %s power-ups', (rule, seed, runIndex, preset, policyName) => {
    const draw = drawOf(rule === 'adaptive');
    const actions: SessionAction[] = [];
    const base = presetPlayer(preset, letterOrder(words));
    const player: Player = {
      ...base,
      choose(run, rng) {
        const letter = base.choose(run, rng);
        actions.push({ type: 'guess', letter });
        return letter;
      },
    };
    const basePolicy = POLICIES[policyName];
    const policy: Policy = {
      ...basePolicy,
      choose(run, r) {
        const slot = basePolicy.choose(run, r);
        if (slot !== null) actions.push({ type: 'power', slot });
        return slot;
      },
    };

    // The records the simulator keeps, caught as it hands them to the game's own `noteCompleted`.
    const kept: adventure.WordRecord[] = [];
    const spy = jest.spyOn(adventure, 'noteCompleted').mockImplementation((a, record, keep) => {
      kept.push(record);
      return { history: [...a.history, record].slice(-keep) };
    });
    let record;
    try {
      record = simulateRun({ rules, theme: 'adventure', difficulty: 'medium', cap: 120, player, policy, pool, adventure: draw, seed, runIndex, bag: emptyBag() }).record;
    } finally {
      spy.mockRestore();
    }

    // Replay the actions through `reduce`: draws use the draw stream and power-up rolls the effect stream, as in the simulator.
    const drawRng = seededRng(mixSeed(seed, runIndex, STREAM.draw));
    const effectRng = seededRng(mixSeed(seed, runIndex, STREAM.effect));
    let current: Rng = drawRng;
    const env = { get rng() { return current; }, content: { pool: poolFor, byId: wordById }, newRunId: () => 'run' };
    const started = startDoc('adventure', 'adventure', { bag: emptyBag(), best: null }, env)!;
    // The first word is a calibration word under either rule, so swapping the rule after it changes nothing drawn.
    let doc: typeof started = { ...started, rules: { ...started.rules, draw } };
    const ids = [doc.run.current!.word.id];
    const records: adventure.WordRecord[] = [];
    let last: adventure.WordRecord | undefined;
    for (const action of actions) {
      if (doc.run.status === 'solved' || doc.run.status === 'milestone') {
        current = drawRng;
        const next = reduce(doc, { type: 'continue' }, env);
        expect(next.kind).toBe('changed');
        doc = next.doc;
        ids.push(doc.run.current!.word.id);
      }
      current = effectRng;
      const next = reduce(doc, action, env);
      expect(next.kind).toBe('changed');
      doc = next.doc;
      const newest = doc.assessment!.history.at(-1);
      if (newest !== last) records.push(newest!);
      last = newest;
    }

    expect(ids).toEqual(record.wordIds);
    expect(records).toEqual(kept);
    expect(doc.run.hits).toBe(record.hits);
  });
});
