import { ALPHABET, lettersOf } from '../answer';
import { ADVENTURE_RULES, CLASSIC_RULES, DIFFICULTY_RULES, LIVES_MARKS } from '../config';
import { nearestTiers, visibleClues } from '../difficulty';
import { EXTRA_CLUE, REMOVE, REVEAL, UNDO } from '../powerUps';
import { livesLeft } from '../run';
import { isNewBest, reconcileContent, reduce, startDoc, type SessionAction, type SessionEnv } from '../runSession';
import {
  currentRules,
  isDifficulty,
  adventureRules,
  isSlot,
  ladderOf,
  parseDoc,
  readBest,
  serializeDoc,
  settleBest,
  type SlotDoc,
} from '../runSnapshot';
import { emptyBag } from '../shuffleBag';
import type { CategoryId, RunMode, RunScope, Word } from '../types';
import { BANK_WORDS, MIXED_WORDS, TWO_CATEGORY_WORDS, bankContent, mixedEnv, testEnv, word } from './helpers';

// A short ladder: the first boss round is the second word (reached at 2 hits).
beforeAll(() => {
  process.env.EXPO_PUBLIC_TEST_LADDER = '1';
});
afterAll(() => {
  delete process.env.EXPO_PUBLIC_TEST_LADDER;
});

function fresh(env: SessionEnv, difficulty: RunMode = 'easy', best = null as SlotDoc['best']): SlotDoc {
  const doc = startDoc('filmy', difficulty, { bag: emptyBag(), best }, env);
  if (!doc) throw new Error('empty pool');
  return doc;
}

function act(doc: SlotDoc, action: SessionAction, env: SessionEnv): SlotDoc {
  const r = reduce(doc, action, env);
  if (r.kind !== 'changed') throw new Error(`${action.type} was ${r.kind}`);
  return r.doc;
}

const answerOf = (doc: SlotDoc) => doc.run.current!.word.answer;
const wrongKeys = (doc: SlotDoc) => ALPHABET.filter((l) => !lettersOf(answerOf(doc)).has(l));
const solve = (doc: SlotDoc, env: SessionEnv) =>
  [...lettersOf(answerOf(doc))].reduce((d, l) => act(d, { type: 'guess', letter: l }, env), doc);
const loseLives = (doc: SlotDoc, n: number, env: SessionEnv) =>
  wrongKeys(doc).slice(0, n).reduce((d, l) => act(d, { type: 'guess', letter: l }, env), doc);
const roundtrip = (doc: SlotDoc) => {
  const r = parseDoc(serializeDoc(doc), doc.theme, doc.mode);
  if (!r.ok) throw new Error(`parse failed: ${r.detail}`);
  return r.doc;
};

describe('snapshot round trip', () => {
  it('restores the complete run, rules and bag without drawing again', () => {
    const env = testEnv(3);
    let doc = fresh(env);
    doc = act(doc, { type: 'power', slot: REVEAL }, env);
    doc = act(doc, { type: 'power', slot: EXTRA_CLUE }, env);
    doc = loseLives(doc, 2, env);
    doc = act(doc, { type: 'power', slot: UNDO }, env);
    doc = act(doc, { type: 'power', slot: REMOVE }, env);
    const play = doc.run.current!;
    expect(play.revealed).toHaveLength(1);
    expect(play.undone).toHaveLength(1);
    expect(play.removed.length).toBeGreaterThan(0);

    const restored = roundtrip(doc);
    expect(restored).toEqual(doc);
    // The same ordered guesses, effects, charges and bag come back every time.
    expect(roundtrip(restored)).toEqual(doc);
    expect(restored.run.current!.wrong).toEqual(play.wrong);
    expect(restored.run.powerUps).toEqual(doc.run.powerUps);
    expect(restored.bag).toEqual(doc.bag);
  });

  it('restores a solved pause and a milestone without replaying the transition', () => {
    const env = testEnv(4);
    const solved = solve(fresh(env), env);
    expect(solved.run.status).toBe('solved');
    expect(roundtrip(solved).run.hits).toBe(1);
    const continued = act(solved, { type: 'continue' }, env);
    const milestone = solve(continued, env);
    expect(milestone.run.status).toBe('milestone');
    const restored = roundtrip(milestone);
    expect(restored).toEqual(milestone);
    expect(restored.run.hits).toBe(2);
    expect(restored.run.lastClub?.hits).toBe(2);
  });

  it('keeps answers with spaces, digits and punctuation unguessable and free', () => {
    const env = testEnv(5, [word('DON 2', 'easy', 'don-2'), word("ROJA & CO.", 'easy', 'roja-co')]);
    const doc = fresh(env);
    const before = doc.run;
    expect(reduce(doc, { type: 'guess', letter: '2' }, env).kind).toBe('ignored');
    expect(reduce(doc, { type: 'guess', letter: ' ' }, env).kind).toBe('ignored');
    expect(reduce(doc, { type: 'guess', letter: '&' }, env).kind).toBe('ignored');
    expect(doc.run).toBe(before);
    const solved = solve(doc, env);
    expect(solved.run.status).toBe('solved');
    expect(roundtrip(solved)).toEqual(solved);
  });
});

describe('snapshot validation', () => {
  const env = testEnv(6);
  const base = fresh(env);
  const parse = (value: unknown) => parseDoc(JSON.stringify(value), 'filmy', 'easy');
  const tweak = (fn: (d: any) => void) => {
    const copy = JSON.parse(serializeDoc(base));
    fn(copy);
    return parse(copy);
  };

  it('accepts the unmodified document', () => {
    expect(parse(base).ok).toBe(true);
  });

  it('starts every run in its difficulty slot, drawing from the bag', () => {
    for (const d of ['easy', 'medium', 'hard'] as const) {
      const doc = fresh(testEnv(2), d);
      expect(doc).toMatchObject({ schema: 2, rulesVersion: 4, mode: d, difficulty: d });
      expect(doc.rules.draw).toEqual({ kind: 'bag' });
      expect(currentRules(d).draw).toEqual({ kind: 'bag' });
    }
  });

  it('rejects an internal ready stage instead of loading a stuck run', () => {
    const solved = solve(base, env);
    const result = tweak(() => undefined);
    expect(result.ok).toBe(true);
    for (const doc of [base, solved]) {
      const copy = JSON.parse(serializeDoc(doc));
      copy.run.status = 'ready';
      const r = parse(copy);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason).toBe('corrupt');
    }
  });

  it.each([
    ['not JSON', () => parseDoc('{nope', 'filmy', 'easy')],
    ['an array', () => parse([])],
    ['another slot', () => parseDoc(serializeDoc(base), 'khana', 'easy')],
    ['a repeated letter', () => tweak((d) => (d.run.current.correct = ['D', 'D']))],
    ['a correct letter outside the answer', () => tweak((d) => (d.run.current.correct = ['Z']))],
    ['a wrong letter inside the answer', () => tweak((d) => (d.run.current.wrong = [[...lettersOf(answerOf(base))][0]]))],
    ['an undone letter that was never wrong', () => tweak((d) => (d.run.current.undone = ['Z']))],
    ['negative lives lost', () => tweak((d) => (d.run.livesLost = -1))],
    ['more lives lost than lives', () => tweak((d) => (d.run.livesLost = 99))],
    ['a non-finite charge', () => tweak((d) => (d.run.powerUps[0] = null))],
    ['three charge slots', () => tweak((d) => (d.run.powerUps = [1, 1, 1]))],
    ['a bag that still holds the current word', () => tweak((d) => d.bag.remaining.push(d.run.current.word.id))],
    ['a bag whose last word is not the current one', () => tweak((d) => (d.bag.last = 'other'))],
    ['a boss flag that disagrees with the ladder', () => tweak((d) => (d.run.current.isBoss = true))],
    ['more clue uses than clues', () => tweak((d) => (d.run.current.cluesRevealed = 5))],
    ['a lost terminal on a run with lives left', () => tweak((d) => (d.terminal = { reason: 'lost', hits: 0, club: null }))],
    ['a best below the best at the start', () => tweak((d) => (d.bestAtStart = { hits: 5, club: null }))],
    ['a chips setting that is not a boolean', () => tweak((d) => (d.rules.clues.showChips = 'yes'))],
    ['rules missing a setting', () => tweak((d) => delete d.rules.config.removeWrongCount)],
    ['rules with a bad ladder', () => tweak((d) => (d.rules.config.ladder = [{ crore: 1, hits: 5 }]))],
    ['a mode that does not match the slot', () => tweak((d) => (d.mode = 'hard'))],
    ['a missing mode', () => tweak((d) => delete d.mode)],
    ['rules without a draw', () => tweak((d) => delete d.rules.draw)],
    ['an unknown draw kind', () => tweak((d) => (d.rules.draw = { kind: 'weighted' }))],
    ['a schedule draw in a difficulty slot', () => tweak((d) => (d.rules.draw = { kind: 'schedule', steps: [{ from: 1, tier: 'easy' }] }))],
  ])('recovers visibly from %s', (_name, make) => {
    const r = make();
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('corrupt');
  });

  it('reports other schema or rules versions as unsupported and keeps their positive best', () => {
    for (const patch of [{ schema: 9 }, { rulesVersion: 9 }]) {
      const r = parse({ ...JSON.parse(serializeDoc(base)), ...patch, best: { hits: 8, club: 50 } });
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.reason).toBe('unsupported');
        expect(r.salvage.best).toEqual({ hits: 8, club: 50 });
      }
    }
  });

  it('rejects a finished run whose result was not settled into the best', () => {
    const lost = loseLives(base, base.rules.config.lives.easy, env);
    expect(lost.terminal?.reason).toBe('lost');
    expect(parse(lost).ok).toBe(true);
    const hit = solve(base, env);
    const abandoned = act(hit, { type: 'abandon' }, env);
    expect(parse(abandoned).ok).toBe(true);
    const unsettled = JSON.parse(serializeDoc(abandoned));
    unsettled.best = null;
    expect(parse(unsettled).ok).toBe(false);
  });
});

describe('bests', () => {
  it('reads a zero-only best as not played and rejects malformed ones', () => {
    expect(readBest({ hits: 0, club: null })).toEqual({ ok: true, best: null });
    expect(readBest(null)).toEqual({ ok: true, best: null });
    expect(readBest({ hits: 6, club: 50 })).toEqual({ ok: true, best: { hits: 6, club: 50 } });
    expect(readBest({ hits: -1, club: null }).ok).toBe(false);
    expect(readBest({ hits: 'x' }).ok).toBe(false);
  });

  it('never lowers a positive best and ignores zero-hit endings', () => {
    expect(settleBest(null, 0, null)).toBeNull();
    expect(settleBest({ hits: 8, club: 50 }, 0, null)).toEqual({ hits: 8, club: 50 });
    expect(settleBest({ hits: 8, club: 50 }, 3, null)).toEqual({ hits: 8, club: 50 });
    expect(settleBest({ hits: 8, club: 50 }, 9, 50)).toEqual({ hits: 9, club: 50 });
  });
});

describe('transitions', () => {
  it('records guesses in order and the final-life loss settles the best at once, exactly once', () => {
    const env = testEnv(7);
    let doc = fresh(env, 'easy', { hits: 4, club: null });
    doc = solve(doc, env);
    doc = act(doc, { type: 'continue' }, env);
    doc = solve(doc, env); // boss at 2 hits -> milestone
    doc = act(doc, { type: 'continue' }, env);
    expect(doc.run.hits).toBe(2);
    const lost = loseLives(doc, doc.rules.config.lives.easy, env);
    expect(lost.run.status).toBe('over');
    expect(lost.terminal).toEqual({ reason: 'lost', hits: 2, club: 50 });
    expect(lost.best).toEqual({ hits: 4, club: null }); // below the existing best: unchanged
    expect(reduce(lost, { type: 'guess', letter: 'Z' }, env).kind).toBe('ignored');
    expect(reduce(lost, { type: 'abandon' }, env).kind).toBe('ignored');
    expect(reduce(lost, { type: 'continue' }, env).kind).toBe('ignored');
    expect(lost.revision).toBeGreaterThan(doc.revision);
  });

  it('a loss with a better score raises the best, and a zero-hit loss leaves it not played', () => {
    const env = testEnv(8);
    const lostAtZero = loseLives(fresh(env), 9, env);
    expect(lostAtZero.terminal?.hits).toBe(0);
    expect(lostAtZero.best).toBeNull();
    expect(isNewBest(lostAtZero)).toBe(false);

    let doc = solve(fresh(env, 'easy', { hits: 1, club: null }), env);
    doc = act(doc, { type: 'continue' }, env);
    const lost = loseLives(doc, 9, env);
    expect(lost.terminal?.hits).toBe(1);
    expect(lost.best).toEqual({ hits: 1, club: null });
    expect(isNewBest(lost)).toBe(false);
    const better = loseLives(act(solve(doc, env), { type: 'continue' }, env), 9, env);
    expect(better.best?.hits).toBe(2);
    expect(isNewBest(better)).toBe(true);
  });

  it('a boss round on the last life: clearing it refills lives once, a wrong guess ends the run', () => {
    const env = testEnv(9);
    let doc = solve(fresh(env), env);
    doc = act(doc, { type: 'continue' }, env);
    expect(doc.run.current!.isBoss).toBe(true);
    // Spend all but the last life on the boss word.
    doc = loseLives(doc, 8, env);
    expect(livesLeft(doc.run, doc.rules.config)).toBe(1);

    const wrong = wrongKeys(doc).find((l) => !doc.run.current!.wrong.includes(l))!;
    const lost = act(doc, { type: 'guess', letter: wrong }, env);
    expect(lost.terminal).toMatchObject({ reason: 'lost', hits: 1 });
    expect(lost.best).toEqual({ hits: 1, club: null });

    const before = doc.run.powerUps[REVEAL];
    const cleared = solve(doc, env);
    expect(cleared.run.status).toBe('milestone');
    expect(cleared.run.hits).toBe(2);
    expect(cleared.run.livesLost).toBe(0);
    expect(cleared.run.powerUps[REVEAL]).toBe(before + 1);
    expect(cleared.terminal).toBeNull();
    expect(cleared.best).toBeNull(); // bests move only when a run ends
    // Replaying the clearing letter does nothing: no second hit or reward.
    expect(reduce(cleared, { type: 'guess', letter: [...lettersOf(answerOf(cleared))][0] }, env).kind).toBe('ignored');
  });

  it('continue draws exactly one word, and a repeated continue is ignored', () => {
    const env = testEnv(10);
    const solved = solve(fresh(env), env);
    const bagBefore = solved.bag.remaining.length;
    const next = act(solved, { type: 'continue' }, env);
    expect(next.run.status).toBe('playing');
    expect(next.bag.remaining.length).toBe(bagBefore - 1);
    expect(next.run.current!.word.id).not.toBe(solved.run.current!.word.id);
    expect(reduce(next, { type: 'continue' }, env).kind).toBe('ignored');
  });

  it('abandon settles the best and ends the run; new run keeps bag and best and resets the rest', () => {
    const env = testEnv(11);
    let doc = solve(fresh(env), env);
    doc = act(doc, { type: 'continue' }, env);
    doc = act(doc, { type: 'power', slot: REVEAL }, env);
    const abandoned = act(doc, { type: 'abandon' }, env);
    expect(abandoned.terminal).toEqual({ reason: 'abandoned', hits: 1, club: null });
    expect(abandoned.best).toEqual({ hits: 1, club: null });
    expect(reduce(abandoned, { type: 'guess', letter: 'A' }, env).kind).toBe('ignored');

    // New run straight from an in-progress run settles it once, atomically.
    const started = act(doc, { type: 'newRun' }, env);
    expect(started.best).toEqual({ hits: 1, club: null });
    expect(started.bestAtStart).toEqual({ hits: 1, club: null });
    expect(started.run).toMatchObject({ hits: 0, livesLost: 0, status: 'playing', powerUps: [2, 1, 1, 1] });
    expect(started.runId).not.toBe(doc.runId);
    expect(started.revision).toBe(doc.revision + 1);
    expect(started.terminal).toBeNull();
    expect(started.bag.remaining).not.toContain(started.run.current!.word.id);
    expect(started.bag.remaining.length).toBeLessThan(doc.bag.remaining.length);
    // From a finished run the best is not settled twice.
    const again = act(abandoned, { type: 'newRun' }, env);
    expect(again.best).toEqual(abandoned.best);
    expect(again.run.hits).toBe(0);
  });

  it('does not change anything when the pool is empty', () => {
    const empty = testEnv(12, []);
    expect(startDoc('filmy', 'easy', { bag: emptyBag(), best: null }, empty)).toBeNull();
    const env = testEnv(12);
    const solved = solve(fresh(env), env);
    expect(reduce(solved, { type: 'continue' }, empty)).toEqual({ kind: 'empty', doc: solved });
    expect(reduce(solved, { type: 'newRun' }, empty).kind).toBe('empty');
  });

  it('applies every power-up effect and keeps hard mode clues locked until used', () => {
    const env = testEnv(13);
    let doc = fresh(env, 'hard');
    expect(doc.rules.clues.hiddenClues).toEqual(['clue', 'extraClue']);
    expect(doc.run.powerUps).toEqual([2, 1, 1, 1]);
    // One extra clue charge: it unlocks the first hidden clue only.
    doc = act(doc, { type: 'power', slot: EXTRA_CLUE }, env);
    expect(doc.run.current!.cluesRevealed).toBe(1);
    expect(reduce(doc, { type: 'power', slot: EXTRA_CLUE }, env).kind).toBe('ignored'); // no charges
    doc = { ...doc, run: { ...doc.run, powerUps: [2, 1, 1, 1] } };
    doc = act(doc, { type: 'power', slot: EXTRA_CLUE }, env);
    expect(doc.run.current!.cluesRevealed).toBe(2);
    doc = { ...doc, run: { ...doc.run, powerUps: [2, 1, 1, 1] } };
    expect(reduce(doc, { type: 'power', slot: EXTRA_CLUE }, env).kind).toBe('ignored'); // nothing left to unlock
    expect(roundtrip(doc)).toEqual(doc);
  });
});

describe('original rules', () => {
  it('finishes a run under the rules it started with, whatever the live config says', () => {
    const env = testEnv(14);
    const doc = fresh(env);
    const old: SlotDoc = {
      ...doc,
      rules: {
        ...doc.rules,
        config: { ...doc.rules.config, lives: { ...doc.rules.config.lives, easy: 3 }, removeWrongCount: 1 },
        clues: { showChips: false, shownClues: ['clue'], hiddenClues: [] },
      },
    };
    expect(currentRules('easy').config.lives.easy).toBe(9);
    const restored = roundtrip(old);
    expect(restored.rules.config.lives.easy).toBe(3);
    // Chips visibility is frozen with the clues: easy shows chips today, this run began without them.
    expect(visibleClues('easy', 0).chips).toBe(true);
    expect(visibleClues('easy', 0, restored.rules.clues).chips).toBe(false);
    const lost = loseLives(restored, 3, env);
    expect(lost.run.status).toBe('over');
    // Clue settings come from the saved rules too: this run has no hidden clue to unlock.
    expect(reduce(restored, { type: 'power', slot: EXTRA_CLUE }, env).kind).toBe('ignored');
    // The reducer used the saved remove count of 1.
    const removed = act(restored, { type: 'power', slot: REMOVE }, env);
    expect(removed.run.current!.removed).toHaveLength(1);
  });

  it('draws the next word from the saved pool, not the live tiers', () => {
    const env = testEnv(16);
    const doc = fresh(env);
    expect(doc.rules.pool).toEqual(['easy']);
    const custom: SlotDoc = { ...doc, rules: { ...doc.rules, pool: ['hard'] }, bag: emptyBag() };
    const next = act(solve(custom, env), { type: 'continue' }, env);
    expect(next.run.current!.word.difficulty).toBe('hard');
  });

  it('executes the saved ladder: a different ladder gives a different boss round', () => {
    const env = testEnv(15);
    const doc = fresh(env);
    const rules = { ...doc.rules, config: { ...doc.rules.config, ladder: [{ crore: 10, hits: 3 }, { crore: 20, hits: 5 }] } };
    expect(ladderOf(rules).isBossWord(2)).toBe(true);
    expect(ladderOf(doc.rules).isBossWord(1)).toBe(true);
    const custom: SlotDoc = { ...doc, rules };
    const solved = solve(custom, env);
    const next = act(solved, { type: 'continue' }, env);
    expect(next.run.current!.isBoss).toBe(false); // hits 1 is not a boss under the saved ladder
  });
});

describe('content recovery', () => {
  /** A playing document with every word-local effect used, on a known word. */
  function spent(env: SessionEnv, hits = 0, boss = false): SlotDoc {
    let doc = fresh(env);
    if (hits) {
      doc = solve(doc, env);
      doc = act(doc, { type: 'continue' }, env);
    }
    expect(doc.run.current!.isBoss).toBe(boss);
    doc = act(doc, { type: 'power', slot: REVEAL }, env);
    doc = act(doc, { type: 'power', slot: EXTRA_CLUE }, env);
    doc = loseLives(doc, 2, env);
    doc = act(doc, { type: 'power', slot: UNDO }, env);
    doc = act(doc, { type: 'power', slot: REMOVE }, env);
    return doc;
  }

  it('leaves a word that is still in the bank untouched, picking up edited clue text', () => {
    const env = testEnv(16);
    const doc = spent(env);
    const edited = BANK_WORDS.map((w) => (w.id === doc.run.current!.word.id ? { ...w, clue: 'A better clue' } : w));
    const r = reconcileContent(doc, testEnv(16, edited));
    expect(r.kind).toBe('same');
    expect(r.doc.revision).toBe(doc.revision);
    expect(r.doc.run.current!.word.clue).toBe('A better clue');
    expect(r.doc.run.current!.removed).toEqual(doc.run.current!.removed);
  });

  it.each([
    ['missing', (id: string) => BANK_WORDS.filter((w) => w.id !== id)],
    ['answer-changed', (id: string) => BANK_WORDS.map((w) => (w.id === id ? { ...w, answer: 'ZZZ' } : w))],
    ['out-of-pool', (id: string) => BANK_WORDS.map((w) => (w.id === id ? { ...w, difficulty: 'hard' as const } : w))],
  ])('replaces a %s word once, refunds exactly, and keeps earned progress', (cause, edit) => {
    const env = testEnv(17);
    const doc = spent(env, 1, true); // a boss round after one hit
    const play = doc.run.current!;
    const uses = { reveal: play.revealed.length, clue: play.cluesRevealed, remove: Math.ceil(play.removed.length / 3) };
    expect(uses).toEqual({ reveal: 1, clue: 1, remove: 1 });
    const bagBefore = doc.bag.remaining.length;

    const r = reconcileContent(doc, testEnv(18, edit(play.word.id)));
    if (r.kind !== 'migrated') throw new Error(`expected migrated, got ${r.kind}`);
    expect(r.migration).toMatchObject({ cause, replacedWordId: play.word.id });
    expect(r.migration.refunds).toEqual(uses);
    const next = r.doc;
    expect(next.revision).toBe(doc.revision + 1);
    expect(next.run.hits).toBe(doc.run.hits);
    expect(next.run.livesLost).toBe(doc.run.livesLost); // undo's restored life stays
    expect(next.run.status).toBe('playing');
    expect(next.run.current!.isBoss).toBe(true);
    expect(next.run.current!.word.id).not.toBe(play.word.id);
    expect(next.run.current).toMatchObject({ correct: [], wrong: [], undone: [], removed: [], revealed: [], cluesRevealed: 0 });
    // Reveal, clue and remove come back; the spent undo does not.
    expect(next.run.powerUps).toEqual([
      doc.run.powerUps[REVEAL] + 1,
      doc.run.powerUps[EXTRA_CLUE] + 1,
      doc.run.powerUps[UNDO],
      doc.run.powerUps[REMOVE] + 1,
    ]);
    expect(next.bag.remaining.length).toBeLessThanOrEqual(bagBefore);
    expect(next.bag.last).toBe(next.run.current!.word.id);
    expect(parseDoc(serializeDoc(next), 'filmy', 'easy').ok).toBe(true);
    // The replacement is stable: reconciling it again changes nothing.
    expect(reconcileContent(next, testEnv(19, edit(play.word.id))).kind).toBe('same');
  });

  it('refunds a partial remove as one use', () => {
    const env = testEnv(20);
    const doc = fresh(env);
    const play = doc.run.current!;
    const letters = wrongKeys(doc).slice(0, 4); // one full use of 3 plus a partial use of 1
    const withRemoved: SlotDoc = { ...doc, run: { ...doc.run, current: { ...play, removed: letters } } };
    const r = reconcileContent(withRemoved, testEnv(20, BANK_WORDS.filter((w) => w.id !== play.word.id)));
    if (r.kind !== 'migrated') throw new Error('expected migrated');
    expect(r.migration.refunds.remove).toBe(2);
    expect(r.doc.run.powerUps[REMOVE]).toBe(doc.run.powerUps[REMOVE] + 2);
  });

  it('treats solved, milestone and finished stages as immutable history', () => {
    const env = testEnv(21);
    const gone = (doc: SlotDoc) => testEnv(22, BANK_WORDS.filter((w) => w.id !== doc.run.current!.word.id));
    const solved = solve(fresh(env), env);
    const milestone = solve(act(solved, { type: 'continue' }, env), env);
    const lost = loseLives(fresh(env), 9, env);
    const abandoned = act(fresh(env), { type: 'abandon' }, env);
    for (const doc of [solved, milestone, lost, abandoned]) {
      const r = reconcileContent(doc, gone(doc));
      expect(r.kind).toBe('same');
      expect(r.doc).toEqual(doc);
    }
    // Continuing draws the next playable word once, under the saved rules.
    const next = act(milestone, { type: 'continue' }, gone(milestone));
    expect(next.run).toMatchObject({ status: 'playing', hits: 2 });
    expect(next.bag.remaining.length).toBe(milestone.bag.remaining.length - 1);
  });

  it('does not award a second hit or reward when a solved word is edited away', () => {
    const env = testEnv(23);
    const milestone = solve(act(solve(fresh(env), env), { type: 'continue' }, env), env);
    const changed = testEnv(24, BANK_WORDS.map((w) => (w.id === milestone.run.current!.word.id ? { ...w, answer: 'ZZZZ' } : w)));
    const r = reconcileContent(milestone, changed);
    expect(r.doc.run.hits).toBe(2);
    expect(r.doc.run.powerUps).toEqual(milestone.run.powerUps);
    expect(r.doc.run.status).toBe('milestone');
    expect(r.doc.run.current!.word.answer).toBe(milestone.run.current!.word.answer);
  });

  it('reports an empty pool without throwing or changing the run', () => {
    const env = testEnv(25);
    const doc = fresh(env);
    const r = reconcileContent(doc, testEnv(25, []));
    expect(r).toEqual({ kind: 'empty', doc });
  });

  it('replacing a word consumes the bag once and cannot repeat a word within a cycle', () => {
    const env = testEnv(26);
    const doc = fresh(env);
    const play = doc.run.current!;
    const bank = BANK_WORDS.filter((w) => w.id !== play.word.id);
    const a = reconcileContent(doc, testEnv(27, bank));
    if (a.kind !== 'migrated') throw new Error('expected migrated');
    expect(a.doc.bag.remaining).not.toContain(a.doc.run.current!.word.id);
    // Applying the saved result to different RNG does not reroll it.
    expect(reconcileContent(a.doc, testEnv(99, bank)).doc.run.current!.word.id).toBe(a.doc.run.current!.word.id);
  });
});

describe('Classic', () => {
  const FAR = [
    { crore: 50, hits: 900 },
    { crore: 100, hits: 901 },
  ];
  const tiered = (easy: number, medium: number, hard: number): Word[] => [
    ...Array.from({ length: easy }, (_, i) => word(`EASY ${i}`, 'easy', `e${i}`)),
    ...Array.from({ length: medium }, (_, i) => word(`MEDIUM ${i}`, 'medium', `m${i}`)),
    ...Array.from({ length: hard }, (_, i) => word(`HARD ${i}`, 'hard', `h${i}`)),
  ];
  /** The document with a ladder no run reaches, so no boss round is in play and only the schedule decides. */
  const noBosses = (doc: SlotDoc): SlotDoc => ({ ...doc, rules: { ...doc.rules, config: { ...doc.rules.config, ladder: FAR } } });
  const classic = (env: SessionEnv, bag = emptyBag()) => noBosses(startDoc('filmy', 'classic', { bag, best: null }, env)!);
  const next = (doc: SlotDoc, env: SessionEnv) => act(solve(doc, env), { type: 'continue' }, env);
  /** The words of the first `levels` levels of a run, and the document at the last one. */
  const play = (start: SlotDoc, levels: number, env: SessionEnv) => {
    const words: Word[] = [];
    let doc = start;
    for (let i = 0; i < levels; i += 1) {
      words.push(doc.run.current!.word);
      if (i < levels - 1) doc = next(doc, env);
    }
    return { words, doc };
  };
  const tiers = (words: Word[]) => words.map((w) => w.difficulty);
  const ids = (words: Word[]) => words.map((w) => w.id);

  it('starts in its own slot on Medium lives and clues plus chips, with every tier in the pool and a copy of the schedule', () => {
    const doc = fresh(testEnv(2), 'classic');
    const medium = DIFFICULTY_RULES[CLASSIC_RULES.rules];
    expect(doc).toMatchObject({ mode: 'classic', difficulty: CLASSIC_RULES.rules, terminal: null });
    expect(doc.rules.config.lives[doc.difficulty]).toBe(medium.lives);
    expect(doc.rules.clues).toEqual({ showChips: true, shownClues: medium.shownClues, hiddenClues: medium.hiddenClues });
    expect(medium.showChips).toBe(false); // challenges of a medium word still hide them
    expect(medium.lives + medium.locked).toBe(LIVES_MARKS);
    expect(doc.rules.pool).toEqual(['easy', 'medium', 'hard']);
    expect(doc.rules.draw).toEqual({ kind: 'schedule', steps: CLASSIC_RULES.schedule });
    expect((doc.rules.draw as { steps: unknown }).steps).not.toBe(CLASSIC_RULES.schedule);
    // Classic plays Medium's rules, so retuning Medium retunes it: this pins the link.
    expect(CLASSIC_RULES.rules).toBe('medium');
  });

  it('draws easy words for levels 1-10, medium for 11-20 and hard from 21, with no repeat', () => {
    const env = testEnv(5, tiered(11, 10, 6));
    const { words, doc } = play(classic(env), 26, env);
    expect(tiers(words)).toEqual([...Array(10).fill('easy'), ...Array(10).fill('medium'), ...Array(6).fill('hard')]);
    expect(new Set(ids(words)).size).toBe(26);
    expect(doc.run.hits).toBe(25);
  });

  it('falls back to the nearest tier once a tier is used up, and repeats nothing until the pool is used', () => {
    const pool = tiered(15, 2, 2);
    const env = testEnv(3, pool);
    const { words } = play(classic(env), pool.length, env);
    expect(new Set(ids(words)).size).toBe(pool.length);
    const t = tiers(words);
    expect(t.slice(0, 10)).toEqual(Array(10).fill('easy'));
    // Levels 11-12 take the two medium words; the rest of 11-20 falls back to easy, then to hard.
    expect(t.slice(10, 12)).toEqual(['medium', 'medium']);
    expect(t.slice(12, 17)).toEqual(Array(5).fill('easy'));
    expect(t.slice(17)).toEqual(['hard', 'hard']);
  });

  it('draws a boss round through drawBoss, over the whole category, and goes back to the schedule after it', () => {
    const env = testEnv(8);
    // The short test ladder puts the first boss round on the second word.
    const boss = next(startDoc('filmy', 'classic', { bag: emptyBag(), best: null }, env)!, env);
    expect(boss.run.current!.isBoss).toBe(true);
    expect(boss.run.current!.word.difficulty).not.toBe('easy');
    const after = next(boss, env);
    expect(after.run.current!.isBoss).toBe(false);
    expect(after.run.current!.word.difficulty).toBe('easy');
  });

  it('reads the schedule saved with the run, not the live config', () => {
    const env = testEnv(6);
    const doc = classic(env);
    const edited: SlotDoc = { ...doc, rules: { ...doc.rules, draw: { kind: 'schedule', steps: [{ from: 1, tier: 'hard' }] } } };
    expect(roundtrip(edited).rules.draw).toEqual({ kind: 'schedule', steps: [{ from: 1, tier: 'hard' }] });
    expect(next(edited, env).run.current!.word.difficulty).toBe('hard');
  });

  it('replaces a removed word at the tier of its level', () => {
    const words = tiered(12, 10, 6);
    const env = testEnv(4, words);
    const { doc } = play(classic(env), 11, env);
    const gone = doc.run.current!.word;
    expect(gone.difficulty).toBe('medium');
    const out = reconcileContent(doc, { ...env, content: bankContent(words.filter((w) => w.id !== gone.id)) });
    expect(out.kind).toBe('migrated');
    if (out.kind === 'migrated') {
      expect(out.doc.run.current!.word.id).not.toBe(gone.id);
      expect(out.doc.run.current!.word.difficulty).toBe('medium');
    }
  });

  it('survives a save and load, a lost run included, and keeps to Medium lives', () => {
    const env = testEnv(9);
    const doc = classic(env);
    expect(roundtrip(doc)).toEqual(doc);
    const lives = doc.rules.config.lives[doc.difficulty];
    const lost = loseLives(doc, lives, env);
    expect(lost.terminal?.reason).toBe('lost');
    expect(roundtrip(lost)).toEqual(lost);
    const tweaked = JSON.parse(serializeDoc(doc));
    tweaked.run.livesLost = lives + 1;
    expect(parseDoc(JSON.stringify(tweaked), 'filmy', 'classic').ok).toBe(false);
  });

  it('keeps a run saved with medium from 6 and hard from 16 on that timing, while a new run gets the later one', () => {
    const env = testEnv(7, tiered(12, 12, 6));
    const doc = classic(env);
    const old: SlotDoc = {
      ...doc,
      rules: {
        ...doc.rules,
        draw: {
          kind: 'schedule',
          steps: [
            { from: 1, tier: 'easy' },
            { from: 6, tier: 'medium' },
            { from: 16, tier: 'hard' },
          ],
        },
      },
    };
    // Saved at level 5, loaded again, then played on across both of its old edges.
    const before = play(roundtrip(old), 5, env);
    const after = play(next(roundtrip(before.doc), env), 11, env);
    expect(after.doc.rules.draw).toEqual(old.rules.draw);
    expect(tiers([...before.words, ...after.words])).toEqual([...Array(5).fill('easy'), ...Array(10).fill('medium'), 'hard']);
    const other = testEnv(7, tiered(12, 12, 6));
    expect(tiers(play(classic(other), 6, other).words)).toEqual(Array(6).fill('easy'));
  });

  describe('validation of a saved schedule', () => {
    const base = fresh(testEnv(6), 'classic');
    const parseWith = (fn: (d: any) => void, mode: RunMode = 'classic') => {
      const copy = JSON.parse(serializeDoc(base));
      fn(copy);
      return parseDoc(JSON.stringify(copy), 'filmy', mode);
    };

    it('accepts a custom schedule that is well formed', () => {
      expect(parseWith((d) => (d.rules.draw.steps = [{ from: 1, tier: 'medium' }, { from: 4, tier: 'hard' }])).ok).toBe(true);
    });

    it.each([
      ['no steps', (d: any) => (d.rules.draw.steps = [])],
      ['steps that are not a list', (d: any) => (d.rules.draw.steps = { from: 1, tier: 'easy' })],
      ['a first step after level 1', (d: any) => (d.rules.draw.steps = [{ from: 2, tier: 'easy' }])],
      ['levels that repeat', (d: any) => (d.rules.draw.steps = [{ from: 1, tier: 'easy' }, { from: 5, tier: 'medium' }, { from: 5, tier: 'hard' }])],
      ['levels that go down', (d: any) => (d.rules.draw.steps = [{ from: 1, tier: 'easy' }, { from: 9, tier: 'medium' }, { from: 4, tier: 'hard' }])],
      ['a fractional level', (d: any) => (d.rules.draw.steps = [{ from: 1, tier: 'easy' }, { from: 2.5, tier: 'hard' }])],
      ['an unknown tier', (d: any) => (d.rules.draw.steps = [{ from: 1, tier: 'legendary' }])],
      [
        'a tier outside the pool',
        (d: any) => {
          d.rules.pool = ['easy', 'medium'];
          d.rules.draw.steps = [{ from: 1, tier: 'easy' }, { from: 6, tier: 'hard' }];
        },
      ],
      ['a bag draw in the Classic slot', (d: any) => (d.rules.draw = { kind: 'bag' })],
      ['a mode that is not Classic', (d: any) => (d.mode = 'medium')],
    ])('recovers visibly from %s', (_name, fn) => {
      const r = parseWith(fn);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason).toBe('corrupt');
    });

    it('reads the difficulty a Classic run was started on from the document: hard is valid, classic is not a difficulty', () => {
      expect(
        parseWith((d) => {
          d.difficulty = 'hard';
          d.run.difficulty = 'hard';
        }).ok,
      ).toBe(true);
      const r = parseWith((d) => {
        d.difficulty = 'classic';
        d.run.difficulty = 'classic';
      });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason).toBe('corrupt');
    });

    it('does not read a Classic document as a Medium one, or the other way round', () => {
      expect(parseWith(() => undefined, 'medium').ok).toBe(false);
      expect(parseDoc(serializeDoc(fresh(testEnv(6), 'medium')), 'filmy', 'classic').ok).toBe(false);
    });
  });

  describe('the start of a run', () => {
    const newRunFrom = (bag: SlotDoc['bag'], env: SessionEnv) => startDoc('filmy', 'classic', { bag, best: null }, env)!;

    it('keeps levels 1-10 easy in every run, however many runs came before it (the 4th run no longer starts harder)', () => {
      const env = testEnv(11, tiered(25, 5, 5));
      let bag = emptyBag();
      for (let run = 1; run <= 8; run += 1) {
        const played = play(noBosses(newRunFrom(bag, env)), 10, env);
        expect(`run ${run}: ${tiers(played.words)}`).toBe(`run ${run}: ${Array(10).fill('easy')}`);
        expect(new Set(ids(played.words)).size).toBe(10);
        bag = played.doc.bag;
      }
    });

    it('carries the bag while it still holds enough easy words, so a cycle finishes before it restarts', () => {
      const env = testEnv(12, tiered(20, 5, 5));
      const first = play(noBosses(newRunFrom(emptyBag(), env)), 10, env);
      const second = play(noBosses(newRunFrom(first.doc.bag, env)), 10, env);
      // Twenty easy words, ten used by the first run: the second run takes the other ten.
      expect(new Set([...ids(first.words), ...ids(second.words)]).size).toBe(20);
    });

    it('starts a fresh cycle without handing back the word just played', () => {
      const spent = { remaining: BANK_WORDS.filter((w) => w.difficulty !== 'easy').map((w) => w.id), last: 'don' };
      for (let seed = 0; seed < 20; seed += 1) {
        const doc = newRunFrom(spent, testEnv(seed));
        expect(doc.run.current!.word.difficulty).toBe('easy');
        expect(doc.run.current!.word.id).not.toBe('don');
      }
    });

    it('starts a fresh cycle when the carried bag holds only 9 unused easy words (levels 1-10 need 10)', () => {
      const words = tiered(15, 2, 2);
      const nine = words.slice(0, 9).map((w) => w.id);
      const doc = newRunFrom({ remaining: nine }, testEnv(15, words));
      expect(doc.run.current!.word.difficulty).toBe('easy');
      // The first word came from a full bag, so the rest of the bank is left in it.
      expect(doc.bag.remaining).toHaveLength(words.length - 1);
    });

    it('keeps a carried bag that holds 10 unused easy words, and draws the first word from them', () => {
      const words = tiered(15, 2, 2);
      const ten = words.slice(0, 10).map((w) => w.id);
      const doc = newRunFrom({ remaining: ten }, testEnv(15, words));
      expect(ten).toContain(doc.run.current!.word.id);
      expect(doc.bag.remaining).toHaveLength(9);
    });

    it('keeps the last word out of a fresh cycle, for every seed, when the pool has only 2 easy words', () => {
      const words = tiered(2, 2, 2);
      for (let seed = 1; seed <= 20; seed += 1) {
        const doc = newRunFrom({ remaining: [], last: 'e0' }, testEnv(seed, words));
        expect(doc.run.current!.word.id).toBe('e1');
      }
    });

    it('judges a tier smaller than the step by its own size', () => {
      // Eight easy words, fewer than the 10 levels of the first step: a bag holding all eight is kept.
      const env = testEnv(14, tiered(8, 5, 5));
      const first = newRunFrom(emptyBag(), env);
      expect(first.bag.remaining).toHaveLength(17);
      const all = Array.from({ length: 8 }, (_, i) => `e${i}`);
      const kept = newRunFrom({ remaining: [...all, 'm0'] }, env);
      expect(kept.bag.remaining).toHaveLength(8);
      // Seven unused easy words are fewer than the eight there are: a fresh cycle.
      expect(newRunFrom({ remaining: [...all.slice(0, 7), 'm0'] }, env).bag.remaining).toHaveLength(17);
    });
  });
});

/** The live category rule as a run saves it. */
function liveByCategory() {
  const { coverage, minWords, window, weak, strong } = ADVENTURE_RULES.byCategory;
  return { coverage, minWords, window, weak, strong };
}

describe('Adventure', () => {
  const FAR = [
    { crore: 50, hits: 900 },
    { crore: 100, hits: 901 },
  ];
  const start = (env: SessionEnv, bag = emptyBag(), best: SlotDoc['best'] = null) => startDoc('adventure', 'adventure', { bag, best }, env)!;
  /** The document with a ladder no run reaches, so no boss round is in play. */
  const noBosses = (doc: SlotDoc): SlotDoc => ({ ...doc, rules: { ...doc.rules, config: { ...doc.rules.config, ladder: FAR } } });
  const next = (doc: SlotDoc, env: SessionEnv) => act(solve(doc, env), { type: 'continue' }, env);
  /** The document on the schedule rule, as with the adaptive switch off. */
  const scheduled = (doc: SlotDoc): SlotDoc => ({ ...doc, rules: { ...doc.rules, draw: adventureRules(undefined, false).draw } });
  const history = (doc: SlotDoc) => doc.assessment!.history;
  /** Plays a perfect solver through `levels` words; each step has the unused words the draw chose from. */
  function playThrough(first: SlotDoc, env: SessionEnv, levels: number) {
    const steps: { doc: SlotDoc; unused: string[]; level: number }[] = [{ doc: first, unused: [first.run.current!.word.id, ...first.bag.remaining], level: 1 }];
    let doc = first;
    for (let level = 2; level <= levels; level += 1) {
      const solved = solve(doc, env);
      doc = act(solved, { type: 'continue' }, env);
      steps.push({ doc, unused: solved.bag.remaining, level });
    }
    return steps;
  }

  it('starts in its own slot on Medium lives and clues plus chips, with every tier in the pool and a copy of the draw rule', () => {
    const doc = start(mixedEnv(2));
    const medium = DIFFICULTY_RULES[ADVENTURE_RULES.rules];
    expect(doc).toMatchObject({ theme: 'adventure', mode: 'adventure', difficulty: 'medium', terminal: null, best: null, assessment: { history: [] } });
    expect(doc.run).toMatchObject({ theme: 'adventure', hits: 0, livesLost: 0, status: 'playing' });
    expect(doc.rules.config.lives.medium).toBe(medium.lives);
    expect(doc.rules.clues).toEqual({ showChips: true, shownClues: medium.shownClues, hiddenClues: medium.hiddenClues });
    expect(doc.rules.pool).toEqual(['easy', 'medium', 'hard']);
    expect(doc.rules.draw).toEqual({
      kind: 'adventure',
      calibration: ADVENTURE_RULES.calibration,
      after: { kind: 'adaptive', window: ADVENTURE_RULES.adaptive.window, grading: ADVENTURE_RULES.adaptive.grading, bands: ADVENTURE_RULES.adaptive.bands },
      keep: ADVENTURE_RULES.byCategory.keep,
      categories: ADVENTURE_RULES.categories,
      byCategory: liveByCategory(),
    });
    const draw = doc.rules.draw as { calibration: { weights: unknown }; after: { bands: unknown }; categories: unknown };
    expect(draw.categories).not.toBe(ADVENTURE_RULES.categories);
    expect(draw.calibration.weights).not.toBe(ADVENTURE_RULES.calibration.weights);
    expect(draw.after.bands).not.toBe(ADVENTURE_RULES.adaptive.bands);
    // Adventure plays Medium's rules, so retuning Medium retunes it: this pins the link.
    expect(ADVENTURE_RULES.rules).toBe('medium');
  });

  it('ignores a carried bag: the first word and the bag are those of an empty one', () => {
    const nearlyUsed = { remaining: ['filmy-hard-0', 'khana-hard-1'], last: 'safar-easy-0' };
    const fresh = start(mixedEnv(5));
    const carried = start(mixedEnv(5), nearlyUsed);
    expect(carried.run.current!.word.id).toBe(fresh.run.current!.word.id);
    expect(carried.bag).toEqual(fresh.bag);
    expect(fresh.bag.remaining).toHaveLength(MIXED_WORDS.length - 1);
  });

  it('draws easy words in levels 1-10, then the schedule with the switch off, with the nearest-tier fallback', () => {
    for (let seed = 1; seed <= 12; seed += 1) {
      const env = mixedEnv(seed);
      const steps = playThrough(noBosses(scheduled(start(env))), env, MIXED_WORDS.length);
      steps.forEach(({ doc, unused, level }, i) => {
        const prev = i ? steps[i - 1].doc.run.current!.word.category : undefined;
        const others = unused.filter((id) => MIXED_WORDS.find((w) => w.id === id)!.category !== prev);
        const eligible = prev && others.length ? others : unused;
        const tiers = new Set(eligible.map((id) => MIXED_WORDS.find((w) => w.id === id)!.difficulty));
        const word = doc.run.current!.word;
        const target = level <= 10 ? 'easy' : level <= 20 ? 'medium' : 'hard';
        expect(`seed ${seed} level ${level}: ${word.difficulty}`).toBe(`seed ${seed} level ${level}: ${nearestTiers(target).find((t) => tiers.has(t))}`);
      });
    }
  });

  it.each([
    ['five categories', MIXED_WORDS],
    ['two categories', TWO_CATEGORY_WORDS],
  ])('never repeats a word, and never a category twice in a row while another has an unused word (%s)', (_name, words) => {
    for (let seed = 1; seed <= 12; seed += 1) {
      const env = mixedEnv(seed, words);
      const steps = playThrough(start(env), env, words.length);
      expect(new Set(steps.map((s) => s.doc.run.current!.word.id)).size).toBe(words.length);
      steps.slice(1).forEach(({ doc, unused }, i) => {
        const prev = steps[i].doc.run.current!.word.category;
        if (unused.some((id) => words.find((w) => w.id === id)!.category !== prev)) expect(doc.run.current!.word.category).not.toBe(prev);
      });
    }
  });

  it('puts boss rounds where the saved ladder says, and takes them from the hardest unused words', () => {
    const env = mixedEnv(3);
    const first = start(env);
    const steps = playThrough(first, env, 16);
    const ladder = ladderOf(first.rules);
    steps.forEach(({ doc }, i) => expect(doc.run.current!.isBoss).toBe(ladder.isBossWord(i)));
    expect(steps.filter((s) => s.doc.run.current!.isBoss).length).toBeGreaterThanOrEqual(4);
    expect(steps[1].doc.run.current!.isBoss).toBe(true);
    expect(steps[1].doc.run.current!.word.difficulty).toBe('hard');
  });

  describe('records', () => {
    it('adds one record in the same document as the solve, the boss win and the loss, and none for anything else', () => {
      const env = mixedEnv(4);
      let doc = start(env);
      expect(history(doc)).toEqual([]);
      // Ignored actions and power-ups that don't finish the word add nothing.
      expect(reduce(doc, { type: 'guess', letter: '2' }, env).kind).toBe('ignored');
      doc = act(doc, { type: 'power', slot: EXTRA_CLUE }, env);
      doc = loseLives(doc, 1, env);
      doc = act(doc, { type: 'power', slot: UNDO }, env);
      doc = act(doc, { type: 'power', slot: REMOVE }, env);
      expect(history(doc)).toEqual([]);

      const solved = solve(doc, env);
      expect(history(solved)).toHaveLength(1);
      expect(history(solved)[0]).toMatchObject({ level: 1, outcome: 'solved', boss: false, wrong: 1, undone: 1, clues: 1, removes: 1, livesLeft: 7 });
      expect(history(solved)[0].category).toBe(doc.run.current!.word.category);
      // A continue or a guess that is ignored adds none.
      const again = act(solved, { type: 'continue' }, env);
      expect(history(again)).toEqual(history(solved));
      expect(reduce(solved, { type: 'guess', letter: 'A' }, env).kind).toBe('ignored');

      // The second word is a boss round: the win is one record, with the lives it ended with.
      const boss = loseLives(again, 2, env);
      const cleared = solve(boss, env);
      expect(cleared.run.status).toBe('milestone');
      expect(history(cleared)).toHaveLength(2);
      expect(history(cleared)[1]).toMatchObject({ level: 2, boss: true, outcome: 'solved', wrong: 2, livesLeft: 5 });
      expect(cleared.run.livesLost).toBe(0);
      expect(history(act(cleared, { type: 'continue' }, env))).toHaveLength(2);
    });

    it('records a word solved by the reveal power-up', () => {
      const env = mixedEnv(6);
      let doc = start(env);
      const letters = [...lettersOf(answerOf(doc))];
      doc = letters.slice(0, -1).reduce((d, l) => act(d, { type: 'guess', letter: l }, env), doc);
      expect(history(doc)).toEqual([]);
      const solved = act(doc, { type: 'power', slot: REVEAL }, env);
      expect(solved.run.status).toBe('solved');
      expect(history(solved)).toHaveLength(1);
      expect(history(solved)[0]).toMatchObject({ outcome: 'solved', reveals: 1, wrong: 0 });
    });

    it('records a loss with the run: terminal, settled best and the lost record in one document, on a boss round on the last life too', () => {
      for (const boss of [false, true]) {
        const env = mixedEnv(7);
        let doc = start(env);
        if (boss) doc = act(solve(doc, env), { type: 'continue' }, env);
        expect(doc.run.current!.isBoss).toBe(boss);
        doc = loseLives(doc, 6, env);
        expect(livesLeft(doc.run, doc.rules.config)).toBe(1);
        const before = history(doc).length;
        expect(before).toBe(boss ? 1 : 0);
        const wrong = wrongKeys(doc).find((l) => !doc.run.current!.wrong.includes(l))!;
        const lost = act(doc, { type: 'guess', letter: wrong }, env);
        expect(lost.terminal).toMatchObject({ reason: 'lost', hits: boss ? 1 : 0 });
        expect(history(lost)).toHaveLength(before + 1);
        expect(history(lost)[before]).toMatchObject({ outcome: 'lost', livesLeft: 0, wrong: 7, boss, level: before + 1 });
        expect(parseDoc(serializeDoc(lost), 'adventure', 'adventure').ok).toBe(true);
      }
    });

    it('adds none for an abandon, and keeps the newest `keep` with consecutive levels', () => {
      const env = mixedEnv(8);
      const keep = 5;
      let doc = start(env);
      // The category rule needs more history than this, so it is left out.
      doc = { ...doc, rules: { ...doc.rules, draw: { ...(doc.rules.draw as object), keep, byCategory: undefined } as SlotDoc['rules']['draw'] } };
      for (let i = 0; i < 9; i += 1) doc = next(doc, env);
      expect(history(doc).map((r) => r.level)).toEqual([5, 6, 7, 8, 9]);
      expect(history(act(doc, { type: 'abandon' }, env))).toEqual(history(doc));
      expect(parseDoc(serializeDoc(doc), 'adventure', 'adventure').ok).toBe(true);
    });

    it('makes records for every word of a long run that stay valid on every write', () => {
      const env = mixedEnv(9);
      let doc = start(env);
      for (let i = 0; i < 25; i += 1) {
        doc = next(doc, env);
        expect(roundtrip(doc)).toEqual(doc);
      }
      expect(history(doc)).toHaveLength(25);
      expect(history(doc)[history(doc).length - 1].level).toBe(25);
    });
  });

  it('starts the next run fresh after a loss: Level 1, a full bag and no history, with the best kept', () => {
    const env = mixedEnv(10);
    let doc = start(env);
    doc = next(doc, env);
    doc = next(doc, env);
    const lost = loseLives(doc, 7, env);
    expect(lost.terminal?.reason).toBe('lost');
    expect(lost.best).toEqual({ hits: 2, club: expect.anything() });
    const fresh = act(lost, { type: 'newRun' }, env);
    expect(fresh).toMatchObject({ mode: 'adventure', best: lost.best, bestAtStart: lost.best, terminal: null, run: { hits: 0, livesLost: 0 }, assessment: { history: [] } });
    expect(fresh.bag.remaining).toHaveLength(MIXED_WORDS.length - 1);
    expect(fresh.runId).not.toBe(lost.runId);
    // Starting over from a run in progress does the same.
    const restarted = act(next(start(env), env), { type: 'newRun' }, env);
    expect(history(restarted)).toEqual([]);
    expect(restarted.bag.remaining).toHaveLength(MIXED_WORDS.length - 1);
  });

  it('replaces a removed word without a record, away from the previous category, with the usual refunds', () => {
    for (let seed = 1; seed <= 50; seed += 1) {
      const env = mixedEnv(seed, TWO_CATEGORY_WORDS);
      const doc = act(act(solve(noBosses(start(env)), env), { type: 'continue' }, env), { type: 'power', slot: REVEAL }, env);
      const gone = doc.run.current!.word;
      // One finished word (the previous one, whose category to avoid); the replaced word is still being played.
      expect(history(doc)).toHaveLength(1);
      const prev = history(doc)[0].category;
      const rec = reconcileContent(doc, mixedEnv(seed + 100, TWO_CATEGORY_WORDS.filter((w) => w.id !== gone.id)));
      if (rec.kind !== 'migrated') {
        expect(`seed ${seed}: ${rec.kind}`).toBe(`seed ${seed}: migrated`);
        continue;
      }
      const replacement = rec.doc.run.current!.word;
      expect(`seed ${seed}: ${replacement.id !== gone.id}`).toBe(`seed ${seed}: true`);
      expect(`seed ${seed}: ${replacement.category}`).not.toBe(`seed ${seed}: ${prev}`);
      expect(`seed ${seed}: ${rec.migration.refunds.reveal}`).toBe(`seed ${seed}: 1`);
      expect(`seed ${seed}: ${JSON.stringify(history(rec.doc))}`).toBe(`seed ${seed}: ${JSON.stringify(history(doc))}`);
      expect(roundtrip(rec.doc)).toEqual(rec.doc);
    }
  });

  it('draws by the rule saved with the run, not the live config', () => {
    const env = mixedEnv(13);
    const doc = noBosses(start(env));
    const hardOnly = { ...(doc.rules.draw as object), calibration: { levels: 5, weights: { easy: 0, medium: 0, hard: 1 } } } as SlotDoc['rules']['draw'];
    const edited = roundtrip({ ...doc, rules: { ...doc.rules, draw: hardOnly } });
    let cur = edited;
    // Levels 2 to 5 are calibration levels: all hard here, where the live weights would never draw one.
    for (let i = 0; i < 4; i += 1) {
      cur = next(cur, env);
      expect(cur.run.current!.word.difficulty).toBe('hard');
    }
  });

  describe('under the category rule (#243)', () => {
    const playTo = (env: SessionEnv, level: number) => {
      let doc = noBosses(start(env));
      for (let i = 1; i < level; i += 1) doc = next(doc, env);
      return doc;
    };

    it('is saved with its own copy of the numbers and read back byte for byte', () => {
      const doc = playTo(mixedEnv(2), 12);
      const draw = doc.rules.draw as { byCategory: { coverage: object; weak: object } };
      expect(draw.byCategory).toEqual(liveByCategory());
      expect(draw.byCategory.coverage).not.toBe(ADVENTURE_RULES.byCategory.coverage);
      expect(draw.byCategory.weak).not.toBe(ADVENTURE_RULES.byCategory.weak);
      const text = serializeDoc(doc);
      const r = parseDoc(text, 'adventure', 'adventure');
      expect(r.ok && serializeDoc(r.doc)).toBe(text);
    });

    it('draws the same next word after a reload, and nothing for a repeated continue', () => {
      for (let seed = 1; seed <= 20; seed += 1) {
        const env = mixedEnv(seed);
        const solved = solve(playTo(env, 8), env);
        const straight = act(solved, { type: 'continue' }, mixedEnv(seed + 50));
        expect(act(roundtrip(solved), { type: 'continue' }, mixedEnv(seed + 50))).toEqual(straight);
        expect(reduce(straight, { type: 'continue' }, env)).toEqual({ kind: 'ignored', doc: straight });
      }
    });

    it('replaces a removed word from the category it was drawn to cover', () => {
      let covering = 0;
      for (let seed = 1; seed <= 60; seed += 1) {
        const env = mixedEnv(seed);
        const doc = playTo(env, 9);
        const gone = doc.run.current!.word;
        if (history(doc).some((r) => r.category === gone.category)) continue;
        covering += 1;
        const rec = reconcileContent(doc, mixedEnv(seed + 100, MIXED_WORDS.filter((w) => w.id !== gone.id)));
        expect(rec.kind === 'migrated' && rec.doc.run.current!.word.category).toBe(gone.category);
      }
      expect(covering).toBeGreaterThan(10);
    });

    it('reads its live switches only when a run starts: either one off leaves it out and keeps 20 records', () => {
      const rule = (doc: SlotDoc) => {
        const draw = doc.rules.draw as { keep: number; byCategory?: object };
        return [draw.keep, 'byCategory' in draw];
      };
      const live = [ADVENTURE_RULES.adaptive.enabled, ADVENTURE_RULES.byCategory.enabled];
      try {
        const env = mixedEnv(5);
        const running = start(env);
        expect(rule(running)).toEqual([60, true]);

        ADVENTURE_RULES.byCategory.enabled = false;
        const off = start(mixedEnv(6));
        expect(rule(off)).toEqual([20, false]);
        expect(off.rules.draw).toEqual(adventureRules(undefined, true, false).draw);
        const resumed = next(roundtrip(running), env);
        expect(rule(resumed)).toEqual([60, true]);
        expect(rule(act(resumed, { type: 'newRun' }, env))).toEqual([20, false]);

        ADVENTURE_RULES.byCategory.enabled = true;
        ADVENTURE_RULES.adaptive.enabled = false;
        expect(rule(start(mixedEnv(7)))).toEqual([20, false]);
      } finally {
        [ADVENTURE_RULES.adaptive.enabled, ADVENTURE_RULES.byCategory.enabled] = live;
      }
    });

    it.each([
      ['no block where it is null', (d: any) => (d.byCategory = null)],
      ['no coverage list', (d: any) => delete d.byCategory.coverage],
      ['a coverage target that is not one', (d: any) => (d.byCategory.coverage[0] = 9)],
      ['a target of 0 words', (d: any) => (d.byCategory.coverage[0].each = 0)],
      ['a target no run can fit', (d: any) => (d.byCategory.coverage[1].by = 9)],
      ['a target past the history kept', (d: any) => (d.byCategory.coverage[1].by = 61)],
      ['no words needed for a score', (d: any) => (d.byCategory.minWords = 0)],
      ['more words needed than the window holds', (d: any) => (d.byCategory.minWords = 4)],
      ['a window past the history kept', (d: any) => (d.byCategory.window = 61)],
      ['no weak nudge', (d: any) => delete d.byCategory.weak],
      ['a lean above 1', (d: any) => (d.byCategory.strong.lean = 1.5)],
      ['a lean that is not a number', (d: any) => (d.byCategory.weak.lean = '-0.3')],
      ['a share of 0', (d: any) => (d.byCategory.weak.share = 0)],
      ['a share above 10', (d: any) => (d.byCategory.strong.share = 11)],
      ['a score above 1', (d: any) => (d.byCategory.strong.minScore = 2)],
      ['weak and strong scores that overlap', (d: any) => (d.byCategory.weak.maxScore = 0.75)],
      ['no category weights', (d: any) => delete d.categories],
      ['a schedule in place of the adaptive rule', (d: any) => (d.after = { kind: 'schedule', steps: [{ from: 1, tier: 'easy' }] })],
    ])('recovers visibly from %s', (_name, fn) => {
      const copy = JSON.parse(serializeDoc(start(mixedEnv(2))));
      fn(copy.rules.draw);
      const r = parseDoc(JSON.stringify(copy), 'adventure', 'adventure');
      expect(r.ok ? 'ok' : r.reason).toBe('corrupt');
    });
  });

  describe('under the adaptive rule (#31)', () => {
    const adaptive = adventureRules(undefined, true, false).draw;
    /** A new run that draws by the adaptive rule. The first word is a calibration word under either rule. */
    const startAdaptive = (env: SessionEnv): SlotDoc => {
      const doc = start(env);
      return { ...doc, rules: { ...doc.rules, draw: adaptive } };
    };
    const calibrated = (env: SessionEnv): SlotDoc => ({
      ...startAdaptive(env),
      rules: { ...startAdaptive(env).rules, draw: { ...(adaptive as object), calibration: { levels: 0, weights: { easy: 1, medium: 0, hard: 0 } } } as SlotDoc['rules']['draw'] },
    });

    it('is saved and read back byte for byte, with its own copy of the numbers', () => {
      const draw = adventureRules(undefined, true, false).draw;
      if (draw.kind !== 'adventure' || draw.after.kind !== 'adaptive') throw new Error('not adaptive');
      expect(draw.after).toEqual({ kind: 'adaptive', window: 5, grading: ADVENTURE_RULES.adaptive.grading, bands: ADVENTURE_RULES.adaptive.bands });
      expect(draw.after.bands).not.toBe(ADVENTURE_RULES.adaptive.bands);
      expect(draw.after.grading).not.toBe(ADVENTURE_RULES.adaptive.grading);
      const text = serializeDoc(startAdaptive(mixedEnv(2)));
      const r = parseDoc(text, 'adventure', 'adventure');
      expect(r.ok && serializeDoc(r.doc)).toBe(text);
    });

    it('draws the same next word after a save and reload as without one', () => {
      for (let seed = 1; seed <= 20; seed += 1) {
        const env = mixedEnv(seed);
        let doc = noBosses(startAdaptive(env));
        for (let i = 0; i < 11; i += 1) doc = next(doc, env);
        const solved = solve(doc, env);
        const straight = act(solved, { type: 'continue' }, mixedEnv(seed + 50));
        expect(act(roundtrip(solved), { type: 'continue' }, mixedEnv(seed + 50))).toEqual(straight);
      }
    });

    it('draws by the run\'s history: after the same word, a strong run gets harder words than a struggling one', () => {
      /** How many of 200 seeds draw a hard word at Level 22, after five words with `wrong` wrong guesses each. */
      const hardAfter = (wrong: number) => {
        let hard = 0;
        for (let seed = 1; seed <= 200; seed += 1) {
          const env = mixedEnv(seed);
          const solved = solve(noBosses(startAdaptive(env)), env);
          const record = { ...history(solved)[0], wrong };
          const doc = { ...solved, run: { ...solved.run, hits: 21 }, assessment: { history: Array(5).fill(record) } };
          if (act(doc, { type: 'continue' }, mixedEnv(seed + 900)).run.current!.word.difficulty === 'hard') hard += 1;
        }
        return hard;
      };
      expect(hardAfter(5)).toBe(0);
      // Flying at level 21+ is 60% hard.
      expect(hardAfter(0)).toBeGreaterThan(90);
      expect(hardAfter(0)).toBeLessThan(150);
    });

    it.each([
      ['five categories', MIXED_WORDS],
      ['two categories', TWO_CATEGORY_WORDS],
    ])('uses up the pool with no repeat, through used-up tiers and a partial bag (%s)', (_name, words) => {
      for (let seed = 1; seed <= 12; seed += 1) {
        const env = mixedEnv(seed, words);
        const steps = playThrough(calibrated(env), env, words.length);
        expect(new Set(steps.map((s) => s.doc.run.current!.word.id)).size).toBe(words.length);
        expect(roundtrip(steps[steps.length - 1].doc)).toEqual(steps[steps.length - 1].doc);
      }
    });

    it('adds no record for a repeated action, and starts a new run with no history', () => {
      const env = mixedEnv(4);
      const solved = solve(startAdaptive(env), env);
      const letter = [...lettersOf(answerOf(solved))][0];
      expect(reduce(solved, { type: 'guess', letter }, env)).toEqual({ kind: 'ignored', doc: solved });
      expect(history(act(solved, { type: 'newRun' }, env))).toEqual([]);
    });

    it('reads the live switch only when a run starts: off gives the schedule, and a run in progress stays adaptive', () => {
      const rule = (doc: SlotDoc) => (doc.rules.draw as { after: { kind: string } }).after.kind;
      const live = ADVENTURE_RULES.adaptive.enabled;
      try {
        ADVENTURE_RULES.adaptive.enabled = true;
        const env = mixedEnv(5);
        const running = start(env);
        expect(rule(running)).toBe('adaptive');

        ADVENTURE_RULES.adaptive.enabled = false;
        expect(rule(start(mixedEnv(6)))).toBe('schedule');
        const resumed = next(roundtrip(running), env);
        expect(rule(resumed)).toBe('adaptive');
        expect(rule(act(resumed, { type: 'newRun' }, env))).toBe('schedule');
      } finally {
        ADVENTURE_RULES.adaptive.enabled = live;
      }
    });

    it.each([
      ['a window of 0', (a: any) => (a.window = 0)],
      ['a window longer than the history kept', (a: any) => (a.window = 21)],
      ['a fractional window', (a: any) => (a.window = 2.5)],
      ['no grading', (a: any) => delete a.grading],
      ['no points', (a: any) => delete a.grading.points],
      ['a grade worth more than 1', (a: any) => (a.grading.points.clean = 2)],
      ['a negative grade', (a: any) => (a.grading.points.struggled = -1)],
      ['a missing limit', (a: any) => delete a.grading.okayMaxHelps],
      ['a negative limit', (a: any) => (a.grading.struggledMaxLives = -1)],
      ['a clean limit above the okay one', (a: any) => (a.grading.cleanMaxWrong = 4)],
      ['no bands', (a: any) => (a.bands = [])],
      ['a first band after level 1', (a: any) => (a.bands[0].from = 2)],
      ['bands out of order', (a: any) => (a.bands[1].from = 1)],
      ['a band with no rows', (a: any) => (a.bands[0].rows = [])],
      ['rows out of order', (a: any) => a.bands[0].rows.reverse()],
      ['two rows at one score', (a: any) => (a.bands[0].rows[1].score = 0.2)],
      ['a score above 1', (a: any) => (a.bands[0].rows[2].score = 1.5)],
      ['odds that are all zero', (a: any) => (a.bands[1].rows[0].weights = { easy: 0, medium: 0, hard: 0 })],
      ['negative odds', (a: any) => (a.bands[1].rows[0].weights.easy = -5)],
    ])('recovers visibly from %s', (_name, fn) => {
      const copy = JSON.parse(serializeDoc(startAdaptive(mixedEnv(2))));
      fn(copy.rules.draw.after);
      const r = parseDoc(JSON.stringify(copy), 'adventure', 'adventure');
      expect(r.ok ? 'ok' : r.reason).toBe('corrupt');
    });

    it('recovers visibly from odds for a tier that is not in the pool', () => {
      const copy = JSON.parse(serializeDoc(startAdaptive(mixedEnv(2))));
      copy.rules.pool = ['easy', 'medium'];
      copy.rules.draw.calibration.weights.hard = 0;
      const r = parseDoc(JSON.stringify(copy), 'adventure', 'adventure');
      expect(r.ok ? 'ok' : r.detail).toContain('not in the pool');
    });
  });

  describe('validation of a saved Adventure run', () => {
    const env = mixedEnv(14);
    let played = scheduled(start(env));
    for (let i = 0; i < 3; i += 1) played = next(played, env);
    const lost = loseLives(played, 7, env);
    const parseWith = (base: SlotDoc, fn: (d: any) => void, theme: RunScope = 'adventure', mode: RunMode = 'adventure') => {
      const copy = JSON.parse(serializeDoc(base));
      fn(copy);
      return parseDoc(JSON.stringify(copy), theme, mode);
    };
    const corrupt = (r: ReturnType<typeof parseDoc>) => {
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason).toBe('corrupt');
    };

    it('reads a run in progress, a solved pause and a lost run, and writes them back byte for byte', () => {
      for (const doc of [start(env), played, solve(played, env), lost]) {
        const text = serializeDoc(doc);
        const r = parseDoc(text, 'adventure', 'adventure');
        expect(r.ok && serializeDoc(r.doc)).toBe(text);
      }
    });

    it.each([
      ['no assessment', (d: any) => delete d.assessment],
      ['an assessment that is null', (d: any) => (d.assessment = null)],
      ['a history that is not a list', (d: any) => (d.assessment.history = {})],
      ['a record counted twice', (d: any) => d.assessment.history.push({ ...d.assessment.history[d.assessment.history.length - 1] })],
      ['a record missing', (d: any) => d.assessment.history.pop()],
      ['the oldest record dropped while the history is shorter than keep', (d: any) => d.assessment.history.shift()],
      ['levels that are not consecutive', (d: any) => (d.assessment.history[0].level = 9)],
      ['a lost record in a run that is not over', (d: any) => (d.assessment.history[0] = { ...d.assessment.history[0], outcome: 'lost', livesLeft: 0 })],
      ['a record with a bad count', (d: any) => (d.assessment.history[0].wrong = -1)],
      ['a record with an unknown tier', (d: any) => (d.assessment.history[0].tier = 'legendary')],
      ['more wrong guesses undone than made', (d: any) => ((d.assessment.history[0].wrong = 0), (d.assessment.history[0].undone = 1))],
      ['a draw of another kind', (d: any) => (d.rules.draw = { kind: 'bag' })],
      ['a schedule draw', (d: any) => (d.rules.draw = { kind: 'schedule', steps: [{ from: 1, tier: 'easy' }] })],
      ['a history size of 0', (d: any) => (d.rules.draw.keep = 0)],
      ['a history size above 100', (d: any) => (d.rules.draw.keep = 101)],
      ['a fractional history size', (d: any) => (d.rules.draw.keep = 2.5)],
      ['weights that are all zero', (d: any) => (d.rules.draw.calibration.weights = { easy: 0, medium: 0, hard: 0 })],
      ['a negative weight', (d: any) => (d.rules.draw.calibration.weights.easy = -1)],
      ['a weight that is not a number', (d: any) => (d.rules.draw.calibration.weights.medium = 'a lot')],
      ['a missing weight', (d: any) => delete d.rules.draw.calibration.weights.hard],
      ['a weight on a tier outside the pool', (d: any) => ((d.rules.pool = ['easy', 'medium']), (d.rules.draw.after.steps = [{ from: 1, tier: 'easy' }]), (d.rules.draw.calibration.weights.hard = 1))],
      ['calibration levels below 0', (d: any) => (d.rules.draw.calibration.levels = -1)],
      ['no calibration', (d: any) => delete d.rules.draw.calibration],
      ['a later rule of another kind', (d: any) => (d.rules.draw.after = { kind: 'random' })],
      ['steps that do not start at level 1', (d: any) => (d.rules.draw.after.steps = [{ from: 2, tier: 'easy' }])],
      ['a step tier outside the pool', (d: any) => ((d.rules.pool = ['easy', 'medium']), (d.rules.draw.calibration.weights.hard = 0))],
      ['category weights that are null', (d: any) => (d.rules.draw.categories = null)],
      ['category weights that are a list', (d: any) => (d.rules.draw.categories = [35, 30, 15, 12, 8])],
      ['a missing category weight', (d: any) => delete d.rules.draw.categories.tyohar],
      ['a weight for an unknown category', (d: any) => (d.rules.draw.categories.masala = 1)],
      ['an unknown category in place of one', (d: any) => (delete d.rules.draw.categories.tyohar, (d.rules.draw.categories.masala = 8))],
      ['a negative category weight', (d: any) => (d.rules.draw.categories.filmy = -1)],
      ['a category weight that is not a number', (d: any) => (d.rules.draw.categories.filmy = '35')],
      ['category weights that are all zero', (d: any) => (d.rules.draw.categories = { filmy: 0, khana: 0, safar: 0, cricket: 0, tyohar: 0 })],
    ])('recovers visibly from %s', (_name, fn) => {
      corrupt(parseWith(played, fn));
    });

    it.each([
      ['the last record from another category', (d: any) => (d.assessment.history[d.assessment.history.length - 1].category = d.run.current.word.category === 'khana' ? 'safar' : 'khana')],
      ['the last record at another level', (d: any) => (d.assessment.history[d.assessment.history.length - 1].level += 1)],
      ['the last record not a boss when the word was', (d: any) => (d.assessment.history[d.assessment.history.length - 1].boss = !d.run.current.isBoss)],
    ])('recovers visibly from %s when the word is finished', (_name, fn) => {
      corrupt(parseWith(solve(played, env), fn));
      corrupt(parseWith(lost, fn));
    });

    it('needs a lost run to end on a lost record, and a lost record to be the last', () => {
      corrupt(parseWith(lost, (d) => (d.assessment.history[d.assessment.history.length - 1] = { ...d.assessment.history[d.assessment.history.length - 1], outcome: 'solved', livesLeft: 1 })));
      corrupt(parseWith(lost, (d) => d.assessment.history.splice(d.assessment.history.length - 1, 0, { ...d.assessment.history[d.assessment.history.length - 1] })));
    });

    it('refuses a solved last record with no lives left, and a lost last record with lives left', () => {
      corrupt(parseWith(played, (d) => (d.assessment.history[d.assessment.history.length - 1].livesLeft = 0)));
      corrupt(parseWith(lost, (d) => (d.assessment.history[d.assessment.history.length - 1].livesLeft = 1)));
    });

    it('reads a run saved before category weights, keeps it without them and carries on', () => {
      const copy = JSON.parse(serializeDoc(played));
      delete copy.rules.draw.categories;
      const text = JSON.stringify(copy);
      const r = parseDoc(text, 'adventure', 'adventure');
      expect(r.ok && serializeDoc(r.doc)).toBe(text);
      if (r.ok) expect(next(r.doc, mixedEnv(16)).rules.draw).not.toHaveProperty('categories');
    });

    it('accepts well formed custom weights, steps and history size', () => {
      expect(parseWith(played, (d) => (d.rules.draw.categories = { filmy: 1, khana: 0, safar: 0, cricket: 0.5, tyohar: 0 })).ok).toBe(true);
      expect(parseWith(played, (d) => (d.rules.draw.calibration = { levels: 0, weights: { easy: 0, medium: 0, hard: 2.5 } })).ok).toBe(true);
      expect(parseWith(played, (d) => (d.rules.draw.after.steps = [{ from: 1, tier: 'hard' }])).ok).toBe(true);
    });

    it('keeps an assessment off every other document, and the other draw kinds off an Adventure one', () => {
      for (const mode of ['medium', 'classic'] as const) {
        const doc = fresh(testEnv(15), mode);
        corrupt(parseWith(doc, (d) => (d.assessment = { history: [] }), 'filmy', mode));
        corrupt(parseWith(doc, (d) => ((d.assessment = null), undefined), 'filmy', mode));
      }
      corrupt(parseWith(fresh(testEnv(15), 'medium'), (d) => (d.rules.draw = (JSON.parse(serializeDoc(played)) as SlotDoc).rules.draw), 'filmy', 'medium'));
      corrupt(parseWith(fresh(testEnv(15), 'classic'), (d) => (d.rules.draw = (JSON.parse(serializeDoc(played)) as SlotDoc).rules.draw), 'filmy', 'classic'));
    });
  });
});

describe('slot identity', () => {
  const CATEGORIES: CategoryId[] = ['filmy', 'khana', 'safar', 'cricket', 'tyohar'];
  const MODES: RunMode[] = ['easy', 'medium', 'hard', 'classic', 'adventure'];

  it('says which scope and mode pairs are slots: a category with a difficulty or classic, adventure with adventure only', () => {
    const slots: string[] = [];
    for (const scope of [...CATEGORIES, 'adventure'] as RunScope[]) {
      for (const mode of MODES) if (isSlot(scope, mode)) slots.push(`${scope}:${mode}`);
    }
    expect(slots).toEqual([...CATEGORIES.flatMap((c) => ['easy', 'medium', 'hard', 'classic'].map((m) => `${c}:${m}`)), 'adventure:adventure']);
    expect(isSlot('adventure', 'easy')).toBe(false);
    expect(isSlot('adventure', 'classic')).toBe(false);
    expect(isSlot('filmy', 'adventure')).toBe(false);
  });

  it('knows a difficulty from the other modes', () => {
    expect(MODES.filter(isDifficulty)).toEqual(['easy', 'medium', 'hard']);
  });

  it.each([
    ['adventure', 'easy'],
    ['adventure', 'medium'],
    ['adventure', 'classic'],
    ['filmy', 'adventure'],
  ] as [RunScope, RunMode][])('starts no run for %s / %s: it is no slot', (scope, mode) => {
    expect(startDoc(scope, mode, { bag: emptyBag(), best: null }, mixedEnv(1))).toBeNull();
  });

  it('still starts every category slot', () => {
    for (const scope of CATEGORIES) {
      for (const mode of ['easy', 'medium', 'hard', 'classic'] as const) {
        expect(startDoc(scope, mode, { bag: emptyBag(), best: null }, testEnv(1))).toMatchObject({ theme: scope, mode });
      }
    }
  });

  it('refuses a document of another slot in the Adventure slot, and an Adventure document in any other', () => {
    const raw = JSON.parse(serializeDoc(fresh(testEnv(2), 'medium')));
    for (const [theme, mode] of [['adventure', 'adventure'], ['adventure', 'medium'], ['filmy', 'adventure']] as [RunScope, RunMode][]) {
      for (const doc of [raw, { ...raw, theme, mode }]) {
        const r = parseDoc(JSON.stringify(doc), theme, mode);
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.reason).toBe('corrupt');
      }
    }
    const adventure = JSON.parse(serializeDoc(startDoc('adventure', 'adventure', { bag: emptyBag(), best: null }, mixedEnv(2))!));
    for (const [theme, mode] of [['filmy', 'medium'], ['filmy', 'classic'], ['filmy', 'adventure'], ['adventure', 'medium']] as [RunScope, RunMode][]) {
      expect(parseDoc(JSON.stringify({ ...adventure, theme, mode }), theme, mode).ok).toBe(false);
    }
  });

  // Serialized by `origin/main` (4177e3e), from `startDoc('filmy', mode, { bag: emptyBag(), best: null }, testEnv(5))`, re-pinned by #183
  // (rules 3, `livesBackOnSolve`, Classic chips), #31 (rules 4, the version number only) and #278 (the Classic schedule's levels only). Their bytes must not change. The older bytes are in `v2Fixtures.ts`.
  const MAIN_MEDIUM = "{\"schema\":2,\"rulesVersion\":4,\"theme\":\"filmy\",\"mode\":\"medium\",\"difficulty\":\"medium\",\"runId\":\"run-1\",\"revision\":0,\"rules\":{\"config\":{\"lives\":{\"easy\":9,\"medium\":7,\"hard\":5},\"livesBackOnSolve\":2,\"ladder\":[{\"crore\":50,\"hits\":2},{\"crore\":100,\"hits\":4},{\"crore\":200,\"hits\":7},{\"crore\":500,\"hits\":11},{\"crore\":1000,\"hits\":16}],\"ladderExtension\":{\"gapGrowth\":5,\"croreSteps\":[1500,2000],\"croreEvery\":1000},\"startPowerUps\":[2,1,1,1],\"milestoneReward\":{\"slot\":0,\"amount\":1},\"removeWrongCount\":3,\"bossCandidates\":3},\"clues\":{\"showChips\":false,\"shownClues\":[\"clue\"],\"hiddenClues\":[\"extraClue\"]},\"pool\":[\"easy\",\"medium\"],\"draw\":{\"kind\":\"bag\"}},\"run\":{\"theme\":\"filmy\",\"difficulty\":\"medium\",\"hits\":0,\"livesLost\":0,\"powerUps\":[2,1,1,1],\"current\":{\"word\":{\"id\":\"jab-we-met\",\"answer\":\"JAB WE MET\",\"difficulty\":\"medium\",\"chips\":[\"1998\",\"Romance\"],\"clue\":\"A clue\",\"extraClue\":\"An extra clue\",\"status\":\"draft\",\"category\":\"filmy\"},\"correct\":[],\"wrong\":[],\"undone\":[],\"removed\":[],\"revealed\":[],\"cluesRevealed\":0,\"isBoss\":false},\"status\":\"playing\",\"lastClub\":null},\"bag\":{\"remaining\":[\"roja\",\"don-2\",\"dilwale\",\"golmaal\",\"koi-mil-gaya\",\"anari\",\"don\",\"bhoot\",\"sholay\",\"pk\",\"raaz\"],\"last\":\"jab-we-met\"},\"best\":null,\"bestAtStart\":null,\"terminal\":null}";
  const MAIN_CLASSIC = "{\"schema\":2,\"rulesVersion\":4,\"theme\":\"filmy\",\"mode\":\"classic\",\"difficulty\":\"medium\",\"runId\":\"run-1\",\"revision\":0,\"rules\":{\"config\":{\"lives\":{\"easy\":9,\"medium\":7,\"hard\":5},\"livesBackOnSolve\":2,\"ladder\":[{\"crore\":50,\"hits\":2},{\"crore\":100,\"hits\":4},{\"crore\":200,\"hits\":7},{\"crore\":500,\"hits\":11},{\"crore\":1000,\"hits\":16}],\"ladderExtension\":{\"gapGrowth\":5,\"croreSteps\":[1500,2000],\"croreEvery\":1000},\"startPowerUps\":[2,1,1,1],\"milestoneReward\":{\"slot\":0,\"amount\":1},\"removeWrongCount\":3,\"bossCandidates\":3},\"clues\":{\"showChips\":true,\"shownClues\":[\"clue\"],\"hiddenClues\":[\"extraClue\"]},\"pool\":[\"easy\",\"medium\",\"hard\"],\"draw\":{\"kind\":\"schedule\",\"steps\":[{\"from\":1,\"tier\":\"easy\"},{\"from\":11,\"tier\":\"medium\"},{\"from\":21,\"tier\":\"hard\"}]}},\"run\":{\"theme\":\"filmy\",\"difficulty\":\"medium\",\"hits\":0,\"livesLost\":0,\"powerUps\":[2,1,1,1],\"current\":{\"word\":{\"id\":\"anari\",\"answer\":\"ANARI\",\"difficulty\":\"easy\",\"chips\":[\"1998\",\"Romance\"],\"clue\":\"A clue\",\"extraClue\":\"An extra clue\",\"status\":\"draft\",\"category\":\"filmy\"},\"correct\":[],\"wrong\":[],\"undone\":[],\"removed\":[],\"revealed\":[],\"cluesRevealed\":0,\"isBoss\":false},\"status\":\"playing\",\"lastClub\":null},\"bag\":{\"remaining\":[\"devdas\",\"pk\",\"lagaan\",\"roja\",\"don-2\",\"dilwale\",\"raaz\",\"bhoot\",\"don\",\"koi-mil-gaya\",\"sholay\",\"jab-we-met\",\"golmaal\"],\"last\":\"anari\"},\"best\":null,\"bestAtStart\":null,\"terminal\":null}";

  it('writes a difficulty document and a Classic document byte for byte as before', () => {
    for (const [mode, literal] of [['medium', MAIN_MEDIUM], ['classic', MAIN_CLASSIC]] as const) {
      const doc = startDoc('filmy', mode, { bag: emptyBag(), best: null }, testEnv(5));
      expect(serializeDoc(doc!)).toBe(literal);
      const parsed = parseDoc(literal, 'filmy', mode);
      expect(parsed.ok && serializeDoc(parsed.doc)).toBe(literal);
    }
  });

  it('keeps the theme of a category document and refuses it for another scope', () => {
    const doc = fresh(testEnv(2), 'medium');
    const raw = JSON.parse(serializeDoc(doc));
    expect(parseDoc(JSON.stringify({ ...raw, theme: 'adventure' }), 'filmy', 'medium').ok).toBe(false);
    expect(parseDoc(serializeDoc(doc), 'filmy', 'medium')).toMatchObject({ ok: true });
  });

  it('refuses a Classic document relabelled for an Adventure slot, in either direction', () => {
    const env = testEnv(2);
    const classic = JSON.parse(serializeDoc(startDoc('filmy', 'classic', { bag: emptyBag(), best: null }, env)!));
    const text = JSON.stringify({ ...classic, mode: 'adventure' });
    expect(parseDoc(text, 'filmy', 'adventure').ok).toBe(false);
    expect(parseDoc(JSON.stringify({ ...classic, theme: 'adventure', mode: 'adventure' }), 'adventure', 'adventure').ok).toBe(false);
    expect(parseDoc(JSON.stringify({ ...classic, theme: 'adventure' }), 'adventure', 'classic').ok).toBe(false);
  });
});

describe('winning lives back on a saved run (#183)', () => {
  const SLOTS = [
    ['filmy', 'classic', () => testEnv(3)],
    ['adventure', 'adventure', () => mixedEnv(3)],
  ] as const;
  const begin = (theme: RunScope, mode: RunMode, env: SessionEnv) =>
    startDoc(theme, mode, { bag: emptyBag(), best: null }, env)!;

  it.each(SLOTS)('%s %s: holds lives through the solved pause, then wins two back with the next word', (theme, mode, make) => {
    const env = make();
    let doc = begin(theme, mode, env);
    doc = solve(loseLives(doc, 3, env), env);
    expect(doc.run.status).toBe('solved');
    expect(doc.run.livesLost).toBe(3);
    const next = act(doc, { type: 'continue' }, env);
    expect(next.run.livesLost).toBe(1);
    expect(roundtrip(next)).toEqual(next);
  });

  it('wins two back from the last life, and never goes above seven', () => {
    const env = testEnv(3);
    let doc = solve(loseLives(begin('filmy', 'classic', env), 6, env), env);
    expect(livesLeft(doc.run, doc.rules.config)).toBe(1);
    doc = act(doc, { type: 'continue' }, env);
    expect(livesLeft(doc.run, doc.rules.config)).toBe(3);
    const fresh = act(solve(begin('filmy', 'classic', env), env), { type: 'continue' }, env);
    expect(livesLeft(fresh.run, fresh.rules.config)).toBe(7);
  });

  it('refills fully on a boss win and wins nothing more on moving on', () => {
    const env = testEnv(4);
    let doc = act(solve(begin('filmy', 'classic', env), env), { type: 'continue' }, env);
    expect(doc.run.current!.isBoss).toBe(true);
    doc = solve(loseLives(doc, 6, env), env);
    expect(doc.run.status).toBe('milestone');
    expect(doc.run.livesLost).toBe(0);
    expect(act(doc, { type: 'continue' }, env).run.livesLost).toBe(0);
  });

  it('ends the run when the last life goes', () => {
    const env = testEnv(3);
    const lost = loseLives(begin('filmy', 'classic', env), 7, env);
    expect(lost.terminal?.reason).toBe('lost');
    expect(reduce(lost, { type: 'continue' }, env).kind).toBe('ignored');
  });

  it('wins nothing back when the run is abandoned or replaced during the solved pause', () => {
    const env = testEnv(3);
    const solved = solve(loseLives(begin('filmy', 'classic', env), 3, env), env);
    const abandoned = act(solved, { type: 'abandon' }, env);
    expect(abandoned.run.livesLost).toBe(3);
    expect(abandoned.terminal).toMatchObject({ reason: 'abandoned', hits: 1 });
    const replaced = act(solved, { type: 'newRun' }, env);
    expect(replaced.run).toMatchObject({ hits: 0, livesLost: 0 });
    expect(replaced.best).toEqual({ hits: 1, club: null });
  });
});
