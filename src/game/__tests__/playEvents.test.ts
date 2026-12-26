import { ALPHABET, lettersOf } from '../answer';
import { runEvents } from '../playEvents';
import { REVEAL } from '../powerUps';
import { reduce, startDoc, type SessionAction, type SessionEnv } from '../runSession';
import type { SlotDoc } from '../runSnapshot';
import { emptyBag } from '../shuffleBag';
import { testEnv } from './helpers';

// A short ladder: the second word is the first boss round.
beforeAll(() => {
  process.env.EXPO_PUBLIC_TEST_LADDER = '1';
});
afterAll(() => {
  delete process.env.EXPO_PUBLIC_TEST_LADDER;
});

const start = (env: SessionEnv) => startDoc('filmy', 'classic', { bag: emptyBag(), best: null }, env)!;

function step(doc: SlotDoc, action: SessionAction, env: SessionEnv) {
  const out = reduce(doc, action, env);
  return { doc: out.doc, events: runEvents(doc, out.doc) };
}

/** Plays letters until the word is over, returning the last transition. */
function play(doc: SlotDoc, letters: string[], env: SessionEnv) {
  let last = { doc, events: runEvents(doc, doc) };
  for (const letter of letters) {
    if (last.doc.run.status !== 'playing') break;
    last = step(last.doc, { type: 'guess', letter }, env);
  }
  return last;
}

const right = (doc: SlotDoc) => [...lettersOf(doc.run.current!.word.answer)];
const wrong = (doc: SlotDoc) => ALPHABET.filter((l) => !lettersOf(doc.run.current!.word.answer).has(l));

describe('runEvents', () => {
  it('reports a new run when there was none', () => {
    const doc = start(testEnv());
    expect(runEvents(null, doc)).toEqual([{ name: 'game_started', facts: { mode: 'classic', category: 'filmy' } }]);
  });

  it('says nothing for a guess or power-up that leaves the word unfinished', () => {
    const env = testEnv();
    const doc = start(env);
    expect(step(doc, { type: 'guess', letter: wrong(doc)[0] }, env).events).toEqual([]);
  });

  it('reports a solved word once, with its facts and no answer or run id', () => {
    const env = testEnv();
    const doc = start(env);
    const missed = step(doc, { type: 'guess', letter: wrong(doc)[0] }, env).doc;
    const { doc: solved, events } = play(missed, right(doc), env);
    expect(events).toEqual([
      {
        name: 'word_finished',
        facts: {
          mode: 'classic',
          word_id: doc.run.current!.word.id,
          category: 'filmy',
          difficulty: doc.run.current!.word.difficulty,
          boss: false,
          level: 1,
          won: true,
          wrong: 1,
          undone: 0,
          reveals: 0,
          clues: 0,
          removes: 0,
        },
      },
    ]);
    // Moving on is not another finished word.
    expect(step(solved, { type: 'continue' }, env).events).toEqual([]);
  });

  it('reports a boss win as a boss word', () => {
    const env = testEnv();
    let doc = play(start(env), right(start(testEnv())), env).doc;
    doc = step(doc, { type: 'continue' }, env).doc;
    const { doc: won, events } = play(doc, right(doc), env);
    expect(won.run.status).toBe('milestone');
    expect(events).toEqual([expect.objectContaining({ name: 'word_finished', facts: expect.objectContaining({ boss: true, level: 2, won: true }) })]);
  });

  it('counts a word solved by the reveal power-up, with the help used', () => {
    const env = testEnv();
    let doc = start(env);
    const letters = right(doc);
    for (const letter of letters.slice(0, -1)) doc = step(doc, { type: 'guess', letter }, env).doc;
    const { events } = step(doc, { type: 'power', slot: REVEAL }, env);
    expect(events).toEqual([expect.objectContaining({ name: 'word_finished', facts: expect.objectContaining({ won: true, reveals: 1 }) })]);
  });

  it('reports the last life as a lost word and a lost run', () => {
    const env = testEnv();
    const doc = start(env);
    const { doc: lost, events } = play(doc, wrong(doc), env);
    expect(lost.terminal?.reason).toBe('lost');
    expect(events).toEqual([
      expect.objectContaining({ name: 'word_finished', facts: expect.objectContaining({ won: false }) }),
      { name: 'run_ended', facts: { mode: 'classic', category: 'filmy', outcome: 'lost', level: 1, hits: 0 } },
    ]);
    // Restarting a lost run starts one and does not end the old one again.
    expect(step(lost, { type: 'newRun' }, env).events).toEqual([{ name: 'game_started', facts: { mode: 'classic', category: 'filmy' } }]);
  });

  it('reports giving up an unfinished run, at the level it had reached', () => {
    const env = testEnv();
    const doc = play(start(env), right(start(testEnv())), env).doc;
    const next = step(doc, { type: 'continue' }, env).doc;
    const ended = { name: 'run_ended', facts: { mode: 'classic', category: 'filmy', outcome: 'abandoned', level: 2, hits: 1 } };
    expect(step(next, { type: 'newRun' }, env).events).toEqual([ended, expect.objectContaining({ name: 'game_started' })]);
    expect(step(next, { type: 'abandon' }, env).events).toEqual([ended]);
  });
});
