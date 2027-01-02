import { ALPHABET, lettersOf } from '@/game/answer';
import { seededRng } from '@/game/rng';
import { parseDoc, serializeDoc, type SlotDoc } from '@/game/runSnapshot';
import { isNewBest, type SessionAction } from '@/game/runSession';
import type { RunMode, RunScope, Word } from '@/game/types';
import { bankContent, BANK_WORDS, MIXED_WORDS, scopedContent, word } from '@/game/__tests__/helpers';
import { V1_DOCS } from '@/game/__tests__/v1Fixtures';

import { track } from '../analytics';
import { createRunStore, runStore, type ActResult, type RawStorage } from '../runStore';
import { keys, type RawRead } from '../storage';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../analytics', () => ({ track: jest.fn() }));

// A short ladder: the second word is the first boss round.
beforeAll(() => {
  process.env.EXPO_PUBLIC_TEST_LADDER = '1';
});
afterAll(() => {
  delete process.env.EXPO_PUBLIC_TEST_LADDER;
});

/** In-memory storage with switches for failing reads/writes and for parking writes until released. */
class FakeStorage implements RawStorage {
  data = new Map<string, string>();
  unreadable = new Set<string>();
  failWrites = false;
  holdWrites = false;
  writes: string[] = [];
  parked: { key: string; raw: string; done: (ok: boolean) => void }[] = [];

  async read(key: string): Promise<RawRead> {
    if (this.unreadable.has(key)) return { ok: false };
    return { ok: true, raw: this.data.get(key) ?? null };
  }

  write(key: string, raw: string): Promise<boolean> {
    if (this.failWrites) return Promise.resolve(false);
    if (!this.holdWrites) {
      this.data.set(key, raw);
      this.writes.push(key);
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      this.parked.push({
        key,
        raw,
        done: (ok) => {
          if (ok) {
            this.data.set(key, raw);
            this.writes.push(key);
          }
          resolve(ok);
        },
      });
    });
  }

  /** Completes the oldest parked write. */
  release(ok = true) {
    const next = this.parked.shift();
    if (!next) throw new Error('no parked write');
    next.done(ok);
  }
}

const flush = async () => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};

function makeStore(storage: FakeStorage, words: Word[] = BANK_WORDS, seed = 1) {
  let n = 0;
  return createRunStore({
    storage,
    rng: seededRng(seed),
    content: bankContent(words),
    newRunId: () => `run-${seed}-${(n += 1)}`,
  });
}

type Store = ReturnType<typeof makeStore>;

const key = keys.run('filmy', 'easy');
const docOf = (out: object): SlotDoc => {
  const doc = (out as { doc?: SlotDoc | null }).doc;
  if (!doc) throw new Error('no doc in the result');
  return doc;
};
const stored = (storage: FakeStorage, theme: RunScope = 'filmy', difficulty: RunMode = 'easy'): SlotDoc => {
  const r = parseDoc(storage.data.get(keys.run(theme, difficulty))!, theme, difficulty);
  if (!r.ok) throw new Error(`stored doc invalid: ${r.detail}`);
  return r.doc;
};
const answerOf = (doc: SlotDoc) => doc.run.current!.word.answer;

async function act(store: Store, doc: SlotDoc, action: SessionAction, theme = 'filmy' as const, d = 'easy' as const) {
  return store.act(theme, d, doc, action);
}

async function solve(store: Store, doc: SlotDoc): Promise<SlotDoc> {
  let cur = doc;
  for (const letter of lettersOf(answerOf(doc))) {
    const r = await act(store, cur, { type: 'guess', letter });
    cur = docOf(r);
  }
  return cur;
}

async function lose(store: Store, doc: SlotDoc, lives = 9): Promise<ActResult> {
  let cur = doc;
  let last: ActResult = { kind: 'ignored', doc };
  const wrong = ALPHABET.filter((l) => !lettersOf(answerOf(doc)).has(l) && !doc.run.current!.wrong.includes(l));
  for (const letter of wrong.slice(0, lives)) {
    last = await act(store, cur, { type: 'guess', letter });
    cur = docOf(last);
  }
  return last;
}

describe('saving and resuming', () => {
  it('starts a run, saves it, and resumes the same run on every reload without drawing again', async () => {
    const storage = new FakeStorage();
    const first = await makeStore(storage, BANK_WORDS, 1).open('filmy', 'easy');
    expect(first).toMatchObject({ kind: 'saved', source: 'started' });
    const doc = docOf(first);
    expect(stored(storage)).toEqual(doc);

    for (const seed of [2, 3, 4]) {
      const again = await makeStore(storage, BANK_WORDS, seed).open('filmy', 'easy');
      expect(again).toMatchObject({ kind: 'saved', source: 'resumed' });
      expect(docOf(again)).toEqual(doc);
    }
    expect(storage.writes).toHaveLength(1);
  });

  it('restores guesses, power-up effects and the matching bag after progress', async () => {
    const storage = new FakeStorage();
    const store = makeStore(storage);
    let doc = docOf(await store.open('filmy', 'easy'));
    doc = docOf(await act(store, doc, { type: 'power', slot: 0 }));
    doc = docOf(await act(store, doc, { type: 'power', slot: 3 }));
    doc = docOf(await lose(store, doc, 2));
    doc = docOf(await act(store, doc, { type: 'power', slot: 2 }));
    const resumed = docOf(await makeStore(storage, BANK_WORDS, 9).open('filmy', 'easy'));
    expect(resumed).toEqual(doc);
    expect(resumed.bag).toEqual(doc.bag);
  });

  it('keeps every theme and difficulty independent, and writes only run keys', async () => {
    const storage = new FakeStorage();
    const store = makeStore(storage);
    const a = docOf(await store.open('filmy', 'easy'));
    const b = docOf(await store.open('filmy', 'medium'));
    const c = docOf(await store.open('khana', 'easy'));
    await solve(store, a);
    expect(stored(storage, 'filmy', 'medium')).toEqual(b);
    expect(stored(storage, 'khana', 'easy')).toEqual(c);
    expect(stored(storage).run.hits).toBe(1);
    expect([...storage.data.keys()].sort()).toEqual(
      [keys.run('filmy', 'easy'), keys.run('filmy', 'medium'), keys.run('khana', 'easy')].sort(),
    );
    // Opening one slot never reads or rewrites another slot's document.
    const other = makeStore(storage);
    expect(docOf(await other.open('filmy', 'medium'))).toEqual(b);
  });

  it('leaves a retired theme\'s saved run (#124) alone: never read, rewritten or deleted', async () => {
    const storage = new FakeStorage();
    const old = '{"theme":"masala","difficulty":"easy","note":"from before the theme was removed"}';
    storage.data.set('run:masala:easy', old);
    storage.data.set('best:masala:easy', '{"hits":9}');
    storage.data.set('bag:masala:easy', '{"used":[]}');
    // Reading any retired key would fail, so opening a live slot must never try.
    for (const k of ['run:masala:easy', 'best:masala:easy', 'bag:masala:easy']) storage.unreadable.add(k);
    const store = makeStore(storage);
    await solve(store, docOf(await store.open('filmy', 'easy')));
    expect(storage.data.get('run:masala:easy')).toBe(old);
    expect(storage.writes).not.toContain('run:masala:easy');
    expect([...storage.data.keys()].sort()).toEqual(['bag:masala:easy', 'best:masala:easy', 'run:filmy:easy', 'run:masala:easy']);
  });
});

describe('legacy data', () => {
  it('seeds a new slot from the legacy bag and best, reading a zero-only best as not played', async () => {
    const storage = new FakeStorage();
    storage.data.set(keys.best('filmy', 'easy'), JSON.stringify({ hits: 8, club: 50 }));
    storage.data.set(keys.bag('filmy', 'easy'), JSON.stringify({ remaining: ['don', 'roja'], last: 'raaz' }));
    storage.data.set(keys.best('filmy', 'medium'), JSON.stringify({ hits: 0, club: null }));
    const store = makeStore(storage);
    const doc = docOf(await store.open('filmy', 'easy'));
    expect(doc.best).toEqual({ hits: 8, club: 50 });
    expect(doc.bag.last).toBe(doc.run.current!.word.id);
    expect(['don', 'roja']).toContain(doc.run.current!.word.id);
    const medium = docOf(await store.open('filmy', 'medium'));
    expect(medium.best).toBeNull();
  });

  it('ignores legacy data once a canonical document exists', async () => {
    const storage = new FakeStorage();
    const doc = docOf(await makeStore(storage).open('filmy', 'easy'));
    storage.data.set(keys.best('filmy', 'easy'), JSON.stringify({ hits: 30, club: 100 }));
    expect(docOf(await makeStore(storage, BANK_WORDS, 5).open('filmy', 'easy'))).toEqual(doc);
  });
});

describe('Classic', () => {
  /** Storage that remembers every key it was asked to read. */
  class SpyStorage extends FakeStorage {
    reads: string[] = [];
    async read(key: string): Promise<RawRead> {
      this.reads.push(key);
      return super.read(key);
    }
  }
  const classicKey = keys.run('filmy', 'classic');
  const actC = (store: Store, doc: SlotDoc, action: SessionAction) => store.act('filmy', 'classic', doc, action);
  const solveC = async (store: Store, doc: SlotDoc) => {
    let cur = doc;
    for (const letter of lettersOf(answerOf(doc))) cur = docOf(await actC(store, cur, { type: 'guess', letter }));
    return cur;
  };

  it('keys its slot by mode', () => {
    expect(classicKey).toBe('run:filmy:classic');
    expect(keys.run('khana', 'medium')).toBe('run:khana:medium');
  });

  it('starts a run in its own slot, saves it, and reads no legacy bag or best key even when they exist', async () => {
    const storage = new SpyStorage();
    for (const d of ['easy', 'medium', 'hard'] as const) {
      storage.data.set(keys.best('filmy', d), JSON.stringify({ hits: 30, club: 100 }));
      storage.data.set(keys.bag('filmy', d), JSON.stringify({ remaining: ['lagaan', 'devdas'], last: 'pk' }));
    }
    const out = await makeStore(storage).open('filmy', 'classic');
    expect(out).toMatchObject({ kind: 'saved', source: 'started' });
    const doc = docOf(out);
    expect(doc).toMatchObject({ mode: 'classic', best: null, bestAtStart: null });
    expect(doc.run.current!.word.difficulty).toBe('easy');
    expect(stored(storage, 'filmy', 'classic')).toEqual(doc);
    expect(storage.writes).toEqual([classicKey]);
    expect(storage.reads.filter((k) => !k.startsWith('run:'))).toEqual([]);
    // Resuming, acting and inspecting stay off the legacy keys too.
    const store = makeStore(storage, BANK_WORDS, 3);
    await store.inspect('filmy', 'classic');
    const resumed = docOf(await store.open('filmy', 'classic'));
    await actC(store, resumed, { type: 'abandon' });
    expect(storage.reads.filter((k) => !k.startsWith('run:'))).toEqual([]);
  });

  it('resumes the same word, level and lives after a restart', async () => {
    const storage = new FakeStorage();
    const store = makeStore(storage);
    let doc = docOf(await store.open('filmy', 'classic'));
    doc = await solveC(store, doc);
    doc = docOf(await actC(store, doc, { type: 'continue' }));
    const wrong = ALPHABET.find((l) => !lettersOf(answerOf(doc)).has(l))!;
    doc = docOf(await actC(store, doc, { type: 'guess', letter: wrong }));
    const resumed = await makeStore(storage, BANK_WORDS, 9).open('filmy', 'classic');
    expect(resumed).toMatchObject({ kind: 'saved', source: 'resumed' });
    const back = docOf(resumed);
    expect(back).toEqual(doc);
    expect(back.run).toMatchObject({ hits: 1, livesLost: 1 });
    expect(back.run.current!.word.id).toBe(doc.run.current!.word.id);
  });

  it('stays apart from the old slots of the same category: runs, bags and bests do not touch', async () => {
    const storage = new FakeStorage();
    const store = makeStore(storage);
    const medium = docOf(await store.open('filmy', 'medium'));
    const mediumBest = { ...medium, best: { hits: 6, club: null }, bestAtStart: { hits: 6, club: null } };
    storage.data.set(keys.run('filmy', 'medium'), serializeDoc(mediumBest));
    const reopened = makeStore(storage, BANK_WORDS, 4);
    const m = docOf(await reopened.open('filmy', 'medium'));
    const c = docOf(await reopened.open('filmy', 'classic'));
    expect(c.best).toBeNull();
    await actC(reopened, await solveC(reopened, c), { type: 'abandon' });
    expect(stored(storage, 'filmy', 'medium')).toEqual(m);
    expect(stored(storage, 'filmy', 'classic').best).toEqual({ hits: 1, club: null });
    // Abandoning Medium settles Medium's own best, and leaves Classic's alone.
    await reopened.act('filmy', 'medium', m, { type: 'abandon' });
    expect(stored(storage, 'filmy', 'medium').best).toEqual({ hits: 6, club: null });
    expect(stored(storage, 'filmy', 'classic').best).toEqual({ hits: 1, club: null });
  });

  it('keeps the bag and settles the best on a New run', async () => {
    const storage = new FakeStorage();
    // Enough easy words that ten are still unused after this short run, so its bag is carried on.
    const extra = ['ONE', 'TWO', 'SIX', 'TEN'].map((answer) => word(answer));
    const store = makeStore(storage, [...BANK_WORDS, ...extra]);
    let doc = docOf(await store.open('filmy', 'classic'));
    doc = docOf(await actC(store, await solveC(store, doc), { type: 'continue' }));
    const lost = docOf(await actC(store, doc, { type: 'abandon' }));
    expect(lost.terminal?.reason).toBe('abandoned');
    const fresh = docOf(await actC(store, lost, { type: 'newRun' }));
    expect(fresh).toMatchObject({ mode: 'classic', revision: lost.revision + 1, best: { hits: 1, club: null }, run: { hits: 0 } });
    // The bag carries: the new word is the next one in it, and nothing the finished run drew is back yet.
    expect(lost.bag.remaining).toContain(fresh.run.current!.word.id);
    expect(fresh.bag.remaining).toEqual(lost.bag.remaining.filter((id) => id !== fresh.run.current!.word.id));
    expect(fresh.run.current!.word.difficulty).toBe('easy');
  });

  it('recovers a corrupt Classic document with its own best and bag, never a legacy one', async () => {
    const storage = new FakeStorage();
    storage.data.set(keys.best('filmy', 'medium'), JSON.stringify({ hits: 30, club: 100 }));
    storage.data.set(classicKey, JSON.stringify({ schema: 2, rulesVersion: 2, mode: 'classic', best: { hits: 4, club: null }, bag: { remaining: ['don'] } }));
    const out = await makeStore(storage).open('filmy', 'classic');
    expect(out).toMatchObject({ kind: 'recovered', reason: 'corrupt' });
    expect(docOf(out).best).toEqual({ hits: 4, club: null });
  });

  it('starts the recovered Classic run from a salvaged bag that still holds 10 easy words', async () => {
    const storage = new FakeStorage();
    const easy = BANK_WORDS.filter((w) => w.difficulty === 'easy').map((w) => w.id);
    expect(easy).toHaveLength(10);
    storage.data.set(classicKey, JSON.stringify({ schema: 2, rulesVersion: 2, mode: 'classic', best: { hits: 4, club: null }, bag: { remaining: easy } }));
    const out = await makeStore(storage).open('filmy', 'classic');
    expect(out).toMatchObject({ kind: 'recovered', reason: 'corrupt' });
    const doc = docOf(out);
    expect(easy).toContain(doc.run.current!.word.id);
    // A fresh cycle would have left 13.
    expect(doc.bag.remaining).toHaveLength(9);
  });
});

describe('Adventure slot', () => {
  class SpyStorage extends FakeStorage {
    reads: string[] = [];
    async read(key: string): Promise<RawRead> {
      this.reads.push(key);
      return super.read(key);
    }
  }
  const adventureKey = keys.run('adventure', 'adventure');
  const legacy = (storage: FakeStorage) => {
    for (const d of ['easy', 'medium', 'hard'] as const) {
      storage.data.set(keys.best('filmy', d), JSON.stringify({ hits: 30, club: 100 }));
      storage.data.set(keys.bag('filmy', d), JSON.stringify({ remaining: ['lagaan'], last: 'pk' }));
    }
  };
  const mixedStore = (storage: FakeStorage, seed = 1) => {
    let n = 0;
    return createRunStore({ storage, rng: seededRng(seed), content: scopedContent(MIXED_WORDS), newRunId: () => `adv-${seed}-${(n += 1)}` });
  };
  const actA = (store: ReturnType<typeof mixedStore>, doc: SlotDoc, action: SessionAction) => store.act('adventure', 'adventure', doc, action);
  const solveA = async (store: ReturnType<typeof mixedStore>, doc: SlotDoc) => {
    let cur = doc;
    for (const letter of lettersOf(answerOf(doc))) cur = docOf(await actA(store, cur, { type: 'guess', letter }));
    return cur;
  };
  const loseA = async (store: ReturnType<typeof mixedStore>, doc: SlotDoc) => {
    let cur = doc;
    for (const letter of ALPHABET.filter((l) => !lettersOf(answerOf(doc)).has(l)).slice(0, 7)) cur = docOf(await actA(store, cur, { type: 'guess', letter }));
    return cur;
  };
  const historyOf = (storage: FakeStorage) => stored(storage, 'adventure', 'adventure').assessment!.history;

  it('keys its slot, apart from the retired Masala keys', () => {
    expect(adventureKey).toBe('run:adventure:adventure');
  });

  it.each([
    ['adventure', 'easy'],
    ['adventure', 'classic'],
    ['filmy', 'adventure'],
  ] as [RunScope, RunMode][])('opens %s / %s as empty, writes nothing and reads only its own key', async (scope, mode) => {
    const storage = new SpyStorage();
    legacy(storage);
    const store = mixedStore(storage);
    expect(await store.inspect(scope, mode)).toEqual({ kind: 'none', best: null });
    expect(await store.open(scope, mode)).toEqual({ kind: 'empty', best: null });
    expect(storage.writes).toEqual([]);
    expect(new Set(storage.reads)).toEqual(new Set([keys.run(scope, mode)]));
  });

  it('starts a fresh run in its own key only, and reads no legacy bag or best key even when they exist', async () => {
    const storage = new SpyStorage();
    legacy(storage);
    expect(await mixedStore(storage).inspect('adventure', 'adventure')).toEqual({ kind: 'none', best: null });
    const out = await mixedStore(storage).open('adventure', 'adventure');
    expect(out).toMatchObject({ kind: 'saved', source: 'started' });
    const doc = docOf(out);
    expect(doc).toMatchObject({ theme: 'adventure', mode: 'adventure', best: null, assessment: { history: [] } });
    expect(storage.writes).toEqual([adventureKey]);
    expect(stored(storage, 'adventure', 'adventure')).toEqual(doc);
    expect(new Set(storage.reads)).toEqual(new Set([adventureKey]));
  });

  it('resumes the level, word, bag, lives, power-ups and history after a restart', async () => {
    const storage = new FakeStorage();
    const store = mixedStore(storage);
    let doc = docOf(await store.open('adventure', 'adventure'));
    doc = await solveA(store, doc);
    doc = docOf(await actA(store, doc, { type: 'continue' }));
    doc = docOf(await actA(store, doc, { type: 'power', slot: 1 }));
    const wrong = ALPHABET.find((l) => !lettersOf(answerOf(doc)).has(l))!;
    doc = docOf(await actA(store, doc, { type: 'guess', letter: wrong }));
    const resumed = await mixedStore(storage, 9).open('adventure', 'adventure');
    expect(resumed).toMatchObject({ kind: 'saved', source: 'resumed' });
    const back = docOf(resumed);
    expect(back).toEqual(doc);
    expect(back.run).toMatchObject({ hits: 1, livesLost: 1 });
    expect(back.assessment!.history).toHaveLength(1);
    expect(storage.writes.filter((k) => k !== adventureKey)).toEqual([]);
  });

  it('rejects a replayed action as stale and keeps the history as it was, in this store and in a second one', async () => {
    const storage = new FakeStorage();
    const store = mixedStore(storage);
    const first = docOf(await store.open('adventure', 'adventure'));
    const solved = await solveA(store, first);
    expect(historyOf(storage)).toHaveLength(1);
    const lastLetter = [...lettersOf(answerOf(first))].pop()!;
    // The guess that solved the word, replayed on the revision before it.
    const before = { runId: first.runId, revision: solved.revision - 1 };
    expect(await store.act('adventure', 'adventure', before, { type: 'guess', letter: lastLetter })).toMatchObject({ kind: 'stale' });
    expect(historyOf(storage)).toHaveLength(1);
    // A second tab that still holds the first revision is stale too, and writes nothing.
    const other = mixedStore(storage, 2);
    const theirs = docOf(await other.open('adventure', 'adventure'));
    await actA(store, solved, { type: 'continue' });
    expect(await actA(other, theirs, { type: 'power', slot: 1 })).toMatchObject({ kind: 'stale' });
    expect(historyOf(storage)).toHaveLength(1);
  });

  it('keeps the word and its record in memory when the write fails, and does not reroll or count again on reopen', async () => {
    const storage = new FakeStorage();
    const store = mixedStore(storage);
    const first = docOf(await store.open('adventure', 'adventure'));
    storage.failWrites = true;
    const solved = await solveA(store, first);
    expect(solved.assessment!.history).toHaveLength(1);
    expect(historyOf(storage)).toHaveLength(0);
    const reopened = await store.open('adventure', 'adventure');
    expect(reopened).toMatchObject({ kind: 'unsaved', cause: 'write-failed' });
    expect(docOf(reopened).assessment!.history).toHaveLength(1);
    storage.failWrites = false;
    expect(await store.open('adventure', 'adventure')).toMatchObject({ kind: 'saved' });
    expect(historyOf(storage)).toHaveLength(1);
  });

  it('settles the best on a loss, starts the next run fresh, and leaves the Classic and difficulty bests alone', async () => {
    const storage = new FakeStorage();
    const store = mixedStore(storage);
    const classic = docOf(await store.open('filmy', 'classic'));
    const medium = docOf(await store.open('filmy', 'medium'));
    storage.data.set(keys.run('filmy', 'classic'), serializeDoc({ ...classic, best: { hits: 8, club: null }, bestAtStart: { hits: 8, club: null } }));
    storage.data.set(keys.run('filmy', 'medium'), serializeDoc({ ...medium, best: { hits: 3, club: null }, bestAtStart: { hits: 3, club: null } }));

    const reopened = mixedStore(storage, 4);
    let doc = docOf(await reopened.open('adventure', 'adventure'));
    expect(doc.best).toBeNull();
    doc = docOf(await actA(reopened, await solveA(reopened, doc), { type: 'continue' }));
    const lost = await loseA(reopened, doc);
    expect(lost.terminal).toMatchObject({ reason: 'lost', hits: 1 });
    expect(historyOf(storage).map((r) => r.outcome)).toEqual(['solved', 'lost']);
    expect(stored(storage, 'adventure', 'adventure').best).toEqual({ hits: 1, club: null });
    expect(await reopened.open('adventure', 'adventure')).toMatchObject({ kind: 'terminal' });

    const next = docOf(await actA(reopened, lost, { type: 'newRun' }));
    expect(next).toMatchObject({ best: { hits: 1, club: null }, run: { hits: 0 }, assessment: { history: [] } });
    expect(next.bag.remaining).toHaveLength(MIXED_WORDS.length - 1);
    expect(stored(storage, 'filmy', 'classic').best).toEqual({ hits: 8, club: null });
    expect(stored(storage, 'filmy', 'medium').best).toEqual({ hits: 3, club: null });
  });

  it('recovers a corrupt Adventure document with its best, never a legacy one, and starts a fresh bag', async () => {
    const storage = new SpyStorage();
    legacy(storage);
    storage.data.set(adventureKey, JSON.stringify({ schema: 2, rulesVersion: 2, theme: 'adventure', mode: 'adventure', best: { hits: 4, club: null }, bag: { remaining: ['filmy-easy-0'] } }));
    const out = await mixedStore(storage).open('adventure', 'adventure');
    expect(out).toMatchObject({ kind: 'recovered', reason: 'corrupt' });
    const doc = docOf(out);
    expect(doc).toMatchObject({ best: { hits: 4, club: null }, bestAtStart: { hits: 4, club: null }, assessment: { history: [] } });
    expect(doc.bag.remaining).toHaveLength(MIXED_WORDS.length - 1);
    expect(new Set(storage.reads)).toEqual(new Set([adventureKey]));
    // A history that was counted twice is corrupt too, and the run it was in is replaced.
    const twice = JSON.parse(storage.data.get(adventureKey)!);
    twice.assessment.history.push({ level: 1, tier: 'easy', category: 'filmy', boss: false, outcome: 'solved', wrong: 0, undone: 0, reveals: 0, clues: 0, removes: 0, livesLeft: 7 });
    storage.data.set(adventureKey, JSON.stringify(twice));
    expect(await mixedStore(storage, 3).open('adventure', 'adventure')).toMatchObject({ kind: 'recovered', reason: 'corrupt' });
  });

  it('opens a category slot and a Classic slot beside it as before', async () => {
    const storage = new FakeStorage();
    const store = mixedStore(storage);
    expect(docOf(await store.open('filmy', 'medium'))).toMatchObject({ theme: 'filmy', mode: 'medium' });
    expect(docOf(await store.open('filmy', 'classic'))).toMatchObject({ theme: 'filmy', mode: 'classic' });
    expect(docOf(await store.open('adventure', 'adventure'))).toMatchObject({ theme: 'adventure', mode: 'adventure' });
    expect(storage.writes).toEqual([keys.run('filmy', 'medium'), keys.run('filmy', 'classic'), adventureKey]);
  });
});

describe('runs saved by the previous build (schema 1)', () => {
  // Written by main's startDoc/reduce before schema 2 existed. Three slots of one category, three stages.
  const slots = [
    ['easy', 'easy.playing-powerups'],
    ['medium', 'medium.solved'],
    ['hard', 'hard.over'],
  ] as const;
  const seed = (storage: FakeStorage) => slots.forEach(([d, name]) => storage.data.set(keys.run('filmy', d), V1_DOCS[name]));
  const v1 = (name: string) => JSON.parse(V1_DOCS[name]);

  it('inspects every old slot as a run to resume or a finished one, never as unreadable', async () => {
    const storage = new FakeStorage();
    seed(storage);
    const store = makeStore(storage);
    const views = await Promise.all(slots.map(([d]) => store.inspect('filmy', d)));
    expect(views.map((v) => v.kind)).toEqual(['resumable', 'resumable', 'terminal']);
    expect(views.map((v) => (v as { doc: SlotDoc }).doc.run.status)).toEqual(['playing', 'solved', 'over']);
    expect(storage.writes).toHaveLength(0);
  });

  it('opens each one as the same run, with no recovery, and writes nothing', async () => {
    const storage = new FakeStorage();
    seed(storage);
    const before = new Map(storage.data);
    for (const [d, name] of slots) {
      const out = await makeStore(storage, BANK_WORDS, 9).open('filmy', d);
      expect(out.kind).toBe(d === 'hard' ? 'terminal' : 'saved');
      if (out.kind === 'saved') expect(out.source).toBe('resumed');
      const doc = docOf(out);
      expect(doc).toMatchObject({ schema: 2, mode: d, difficulty: d, runId: v1(name).runId, revision: v1(name).revision });
      expect(doc.run).toEqual(v1(name).run);
      expect(doc.bag).toEqual(v1(name).bag);
      expect(doc.best).toEqual(v1(name).best);
      expect(doc.bestAtStart).toEqual(v1(name).bestAtStart);
      expect(doc.run.current).toEqual(v1(name).run.current);
    }
    expect(storage.writes).toHaveLength(0);
    expect(storage.data).toEqual(before); // the stored bytes are the old document, untouched
  });

  it('saves the next action as the current version with the same run id and the next revision', async () => {
    const storage = new FakeStorage();
    seed(storage);
    const store = makeStore(storage);
    const doc = docOf(await store.open('filmy', 'easy'));
    const out = await act(store, doc, { type: 'guess', letter: [...lettersOf(answerOf(doc))].find((l) => !doc.run.current!.correct.includes(l))! });
    expect(out.kind).toBe('saved');
    const saved = JSON.parse(storage.data.get(keys.run('filmy', 'easy'))!);
    expect(saved).toMatchObject({ schema: 2, rulesVersion: 4, mode: 'easy', runId: v1('easy.playing-powerups').runId, revision: v1('easy.playing-powerups').revision + 1 });
    expect(saved.rules.draw).toEqual({ kind: 'bag' });
    expect(storage.writes).toEqual([keys.run('filmy', 'easy')]); // the other two slots were not touched
    expect(storage.data.get(keys.run('filmy', 'medium'))).toBe(V1_DOCS['medium.solved']);
    // ...and a restart now reads the upgraded document.
    expect(docOf(await makeStore(storage, BANK_WORDS, 4).open('filmy', 'easy'))).toEqual(docOf(out));
  });

  it('continues a solved v1 run: the next word, one write, version 2', async () => {
    const storage = new FakeStorage();
    seed(storage);
    const store = makeStore(storage);
    const doc = docOf(await store.open('filmy', 'medium'));
    const next = docOf(await store.act('filmy', 'medium', doc, { type: 'continue' }));
    expect(next).toMatchObject({ schema: 2, mode: 'medium', runId: doc.runId, revision: doc.revision + 1 });
    expect(next.run.hits).toBe(doc.run.hits);
    expect(next.run.current!.word.id).not.toBe(doc.run.current!.word.id);
    expect(storage.writes).toHaveLength(1);
  });

  it('ignores the legacy bag and best keys, as it does for any saved run', async () => {
    const storage = new FakeStorage();
    seed(storage);
    storage.data.set(keys.best('filmy', 'easy'), JSON.stringify({ hits: 30, club: 100 }));
    storage.data.set(keys.bag('filmy', 'easy'), JSON.stringify({ remaining: ['don'], last: 'raaz' }));
    const doc = docOf(await makeStore(storage).open('filmy', 'easy'));
    expect(doc.best).toEqual(v1('easy.playing-powerups').best);
    expect(doc.bag).toEqual(v1('easy.playing-powerups').bag);
  });

  it('shares the stale check: a second store holding the migrated run gets stale once the first writes', async () => {
    const storage = new FakeStorage();
    seed(storage);
    const x = makeStore(storage, BANK_WORDS, 1);
    const y = makeStore(storage, BANK_WORDS, 2);
    const seenByX = docOf(await x.open('filmy', 'easy'));
    const seenByY = docOf(await y.open('filmy', 'easy'));
    expect(seenByY).toEqual(seenByX);
    const wrote = docOf(await x.act('filmy', 'easy', seenByX, { type: 'abandon' }));
    const late = await y.act('filmy', 'easy', seenByY, { type: 'abandon' });
    expect(late).toEqual({ kind: 'stale', doc: wrote });
    expect(stored(storage)).toEqual(wrote);
  });

  it('a New run on a finished v1 run keeps the bag and the settled best, and starts a version 2 run', async () => {
    const storage = new FakeStorage();
    storage.data.set(keys.run('filmy', 'easy'), V1_DOCS['easy.over']);
    const old = v1('easy.over');
    expect(old.terminal.reason).toBe('lost');
    expect(old.bag.remaining.length).toBeGreaterThan(0);
    const store = makeStore(storage);
    const end = docOf(await store.open('filmy', 'easy'));
    const out = await act(store, end, { type: 'newRun' });
    expect(out.kind).toBe('saved');
    const next = docOf(out);
    expect(next).toMatchObject({ schema: 2, mode: 'easy', revision: old.revision + 1, terminal: null, best: old.best });
    expect(next.runId).not.toBe(old.runId);
    expect(next.run.hits).toBe(0);
    // The bag carried over: the word drawn left the old bag, and nothing else changed.
    expect(next.bag.remaining).toEqual(old.bag.remaining.filter((id: string) => id !== next.run.current!.word.id));
    expect(stored(storage)).toEqual(next);
  });
});

describe('explicit recovery and unsaved outcomes', () => {
  it('returns unsaved, not saved, when the write fails, and does not reroll on reopen', async () => {
    const storage = new FakeStorage();
    storage.failWrites = true;
    const store = makeStore(storage);
    const out = await store.open('filmy', 'easy');
    expect(out).toMatchObject({ kind: 'unsaved', cause: 'write-failed' });
    const doc = docOf(out);
    expect(storage.data.size).toBe(0);
    const again = await store.open('filmy', 'easy');
    expect(again).toMatchObject({ kind: 'unsaved', cause: 'write-failed' });
    expect(docOf(again)).toEqual(doc);

    // Once storage works, the next change saves the whole current document.
    storage.failWrites = false;
    const acted = await act(store, doc, { type: 'power', slot: 0 });
    expect(acted.kind).toBe('saved');
    expect(stored(storage)).toEqual(docOf(acted));
  });

  it('plays unsaved and writes nothing when the canonical read fails', async () => {
    const storage = new FakeStorage();
    storage.unreadable.add(key);
    const store = makeStore(storage);
    const out = await store.open('filmy', 'easy');
    expect(out).toMatchObject({ kind: 'unsaved', cause: 'read-failed' });
    const acted = await act(store, docOf(out), { type: 'power', slot: 0 });
    expect(acted).toMatchObject({ kind: 'unsaved', cause: 'read-failed' });
    expect(storage.writes).toHaveLength(0);
  });

  it('does not write a blank best when a missing run meets an unreadable legacy best', async () => {
    const storage = new FakeStorage();
    storage.data.set(keys.best('filmy', 'easy'), JSON.stringify({ hits: 8, club: 50 }));
    storage.unreadable.add(keys.best('filmy', 'easy'));
    const out = await makeStore(storage).open('filmy', 'easy');
    expect(out.kind).toBe('unsaved');
    expect(storage.writes).toHaveLength(0);
    storage.unreadable.clear();
    expect(docOf(await makeStore(storage).open('filmy', 'easy')).best).toEqual({ hits: 8, club: 50 });
  });

  it('keeps a legacy 8-hit best when malformed canonical JSON meets a temporarily unavailable legacy read', async () => {
    const storage = new FakeStorage();
    storage.data.set(key, '{"schema":1,"broken');
    storage.data.set(keys.best('filmy', 'easy'), JSON.stringify({ hits: 8, club: 50 }));
    storage.unreadable.add(keys.best('filmy', 'easy'));

    const blocked = await makeStore(storage).open('filmy', 'easy');
    expect(blocked).toMatchObject({ kind: 'unsaved', cause: 'read-failed', recovery: 'corrupt' });
    expect(storage.writes).toHaveLength(0);
    expect(storage.data.get(key)).toBe('{"schema":1,"broken'); // nothing authoritative was written

    storage.unreadable.clear();
    const recovered = await makeStore(storage).open('filmy', 'easy');
    expect(recovered).toMatchObject({ kind: 'recovered', reason: 'corrupt' });
    expect(docOf(recovered).best).toEqual({ hits: 8, club: 50 });
    expect(stored(storage).best).toEqual({ hits: 8, club: 50 });
  });

  it('blocks writes for an unreadable legacy bag as well, whatever the recovery reason', async () => {
    const storage = new FakeStorage();
    storage.data.set(key, JSON.stringify({ schema: 7, rulesVersion: 1, best: { hits: 5, club: null } }));
    storage.unreadable.add(keys.bag('filmy', 'easy'));
    const out = await makeStore(storage).open('filmy', 'easy');
    expect(out).toMatchObject({ kind: 'unsaved', cause: 'read-failed', recovery: 'unsupported' });
    expect(storage.writes).toHaveLength(0);
  });

  it('recovers from corrupt data visibly, keeping the best from the legacy key and the bad document', async () => {
    const storage = new FakeStorage();
    const good = docOf(await makeStore(storage).open('filmy', 'easy'));
    const bad = JSON.parse(serializeDoc(good));
    bad.run.livesLost = 99;
    bad.best = { hits: 12, club: 100 };
    storage.data.set(key, JSON.stringify(bad));
    storage.data.set(keys.best('filmy', 'easy'), JSON.stringify({ hits: 8, club: 50 }));
    const out = await makeStore(storage, BANK_WORDS, 7).open('filmy', 'easy');
    expect(out).toMatchObject({ kind: 'recovered', reason: 'corrupt' });
    expect(docOf(out).best).toEqual({ hits: 12, club: 100 });
    expect(docOf(out).run.hits).toBe(0);
    expect(stored(storage).runId).toBe(docOf(out).runId);
  });

  it('reports other schema versions as unsupported', async () => {
    const storage = new FakeStorage();
    storage.data.set(key, JSON.stringify({ schema: 99, rulesVersion: 1 }));
    expect(await makeStore(storage).open('filmy', 'easy')).toMatchObject({ kind: 'recovered', reason: 'unsupported' });
  });

  it('recovers from a persisted internal ready stage instead of loading a stuck run', async () => {
    const storage = new FakeStorage();
    const doc = docOf(await makeStore(storage).open('filmy', 'easy'));
    const other = makeStore(storage, BANK_WORDS, 3);
    await other.open('filmy', 'easy');
    const solved = await solve(other, doc);
    for (const source of [doc, solved]) {
      const copy = JSON.parse(serializeDoc(source));
      copy.run.status = 'ready';
      storage.data.set(key, JSON.stringify(copy));
      const out = await makeStore(storage, BANK_WORDS, 4).open('filmy', 'easy');
      expect(out).toMatchObject({ kind: 'recovered', reason: 'corrupt' });
      expect(docOf(out).run.status).toBe('playing');
    }
  });

  it('inspects a slot without drawing or writing', async () => {
    const storage = new FakeStorage();
    const store = makeStore(storage);
    expect(await store.inspect('filmy', 'easy')).toEqual({ kind: 'none', best: null });
    storage.unreadable.add(key);
    expect(await store.inspect('filmy', 'easy')).toMatchObject({ kind: 'unreadable', reason: 'unavailable' });
    storage.unreadable.clear();
    storage.data.set(key, 'nope');
    expect(await store.inspect('filmy', 'easy')).toMatchObject({ kind: 'unreadable', reason: 'corrupt' });
    expect(storage.writes).toHaveLength(0);
    storage.data.clear();
    const doc = docOf(await store.open('filmy', 'easy'));
    expect(await store.inspect('filmy', 'easy')).toEqual({ kind: 'resumable', doc, unsaved: null });
  });

  it('reports an empty pool without writing or throwing', async () => {
    const storage = new FakeStorage();
    expect(await makeStore(storage, []).open('filmy', 'easy')).toEqual({ kind: 'empty', best: null });
    expect(storage.writes).toHaveLength(0);
  });
});

describe('solve, boss and terminal transitions across restarts', () => {
  it('settles a solve and a boss reward once, however often the screen is reloaded', async () => {
    const storage = new FakeStorage();
    const store = makeStore(storage);
    let doc = docOf(await store.open('filmy', 'easy'));
    doc = await solve(store, doc);
    expect(doc.run).toMatchObject({ status: 'solved', hits: 1 });
    for (let i = 0; i < 3; i += 1) {
      const r = docOf(await makeStore(storage, BANK_WORDS, i + 2).open('filmy', 'easy'));
      expect(r.run).toMatchObject({ status: 'solved', hits: 1 });
    }
    doc = docOf(await act(store, doc, { type: 'continue' }));
    expect(doc.run.current!.isBoss).toBe(true);
    const reveals = doc.run.powerUps[0];
    doc = await solve(store, doc);
    expect(doc.run).toMatchObject({ status: 'milestone', hits: 2 });
    expect(doc.run.powerUps[0]).toBe(reveals + 1);
    for (let i = 0; i < 3; i += 1) {
      const r = docOf(await makeStore(storage, BANK_WORDS, i + 10).open('filmy', 'easy'));
      expect(r.run).toMatchObject({ status: 'milestone', hits: 2 });
      expect(r.run.powerUps[0]).toBe(reveals + 1);
    }
    // Continue twice from the same screen: one draw.
    const next = await act(store, doc, { type: 'continue' });
    const dup = await act(store, doc, { type: 'continue' });
    expect(next.kind).toBe('saved');
    expect(dup.kind).toBe('stale');
    expect(stored(storage).run.status).toBe('playing');
  });

  it('keeps the old run terminal after a final-life loss and never resumes it', async () => {
    const storage = new FakeStorage();
    const store = makeStore(storage);
    let doc = docOf(await store.open('filmy', 'easy'));
    doc = await solve(store, doc);
    doc = docOf(await act(store, doc, { type: 'continue' }));
    const lost = await lose(store, doc);
    expect(lost.kind).toBe('saved');
    const end = docOf(lost);
    expect(end.terminal).toMatchObject({ reason: 'lost', hits: 1 });
    expect(end.best).toEqual({ hits: 1, club: null });
    for (const seed of [2, 3]) {
      const out = await makeStore(storage, BANK_WORDS, seed).open('filmy', 'easy');
      expect(out).toMatchObject({ kind: 'terminal', saved: true });
      expect(docOf(out)).toEqual(end);
    }
    const again = await act(store, end, { type: 'guess', letter: 'A' });
    expect(again.kind).toBe('ignored');
  });

  it('a final loss still pending in storage leaves the restart on the previous complete state', async () => {
    const storage = new FakeStorage();
    const store = makeStore(storage);
    let doc = docOf(await store.open('filmy', 'easy'));
    doc = await solve(store, doc);
    doc = docOf(await act(store, doc, { type: 'continue' }));
    const wrong = ALPHABET.filter((l) => !lettersOf(answerOf(doc)).has(l));
    for (const l of wrong.slice(0, 8)) doc = docOf(await act(store, doc, { type: 'guess', letter: l }));
    const before = stored(storage);
    expect(before.run.livesLost).toBe(8);

    storage.holdWrites = true;
    const pending = act(store, doc, { type: 'guess', letter: wrong[8] });
    await flush();
    const duplicate = act(store, doc, { type: 'guess', letter: wrong[8] }); // queued behind the first, stale
    const abandon = act(store, doc, { type: 'abandon' }); // would overtake with the old identity
    await flush();
    expect(storage.parked).toHaveLength(1);

    // Restart while the write is in flight: the previous completed document, with its old best.
    const midway = await makeStore(storage, BANK_WORDS, 5).open('filmy', 'easy');
    expect(docOf(midway)).toEqual(before);
    expect(docOf(midway).best).toBeNull();
    expect(storage.parked).toHaveLength(1); // resuming read the old document and wrote nothing

    storage.release();
    const done = await pending;
    expect(done.kind).toBe('saved');
    expect(await duplicate).toMatchObject({ kind: 'stale' });
    expect(await abandon).toMatchObject({ kind: 'stale' });
    expect(storage.parked).toHaveLength(0);

    const after = stored(storage);
    expect(after.terminal).toMatchObject({ reason: 'lost', hits: 1 });
    expect(after.best).toEqual({ hits: 1, club: null });
    expect(after.run.status).toBe('over');
    expect(after.bag).toEqual(before.bag);
  });

  it('abandoning and starting a New run are single writes with a consistent run, bag and best', async () => {
    const storage = new FakeStorage();
    const store = makeStore(storage);
    let doc = docOf(await store.open('filmy', 'easy'));
    doc = await solve(store, doc);
    doc = docOf(await act(store, doc, { type: 'continue' }));
    const before = stored(storage);

    storage.holdWrites = true;
    const newRun = act(store, doc, { type: 'newRun' });
    const staleAbandon = act(store, doc, { type: 'abandon' });
    const staleAgain = act(store, doc, { type: 'newRun' });
    await flush();
    expect(storage.parked).toHaveLength(1);
    expect(stored(storage)).toEqual(before); // nothing partial is visible

    storage.release();
    const started = docOf(await newRun);
    expect(await staleAbandon).toMatchObject({ kind: 'stale' });
    expect(await staleAgain).toMatchObject({ kind: 'stale' });
    expect(storage.parked).toHaveLength(0);

    const after = stored(storage);
    expect(after).toEqual(started);
    expect(after.runId).not.toBe(before.runId);
    expect(after.best).toEqual({ hits: 1, club: null }); // the abandoned run settled
    expect(after.bestAtStart).toEqual({ hits: 1, club: null });
    expect(after.run).toMatchObject({ hits: 0, livesLost: 0, status: 'playing', powerUps: [2, 1, 1, 1] });
    expect(after.bag.remaining).not.toContain(after.run.current!.word.id);
    expect(after.bag.last).toBe(after.run.current!.word.id);
    expect(after.terminal).toBeNull();
  });

  it('a failed terminal write leaves the previous document and reports unsaved', async () => {
    const storage = new FakeStorage();
    const store = makeStore(storage);
    let doc = docOf(await store.open('filmy', 'easy'));
    doc = await solve(store, doc);
    const before = stored(storage);
    storage.failWrites = true;
    const out = await act(store, doc, { type: 'abandon' });
    expect(out).toMatchObject({ kind: 'unsaved', cause: 'write-failed' });
    expect(docOf(out).best).toEqual({ hits: 1, club: null });
    expect(stored(storage)).toEqual(before);
    const reopened = await makeStore(storage, BANK_WORDS, 2).open('filmy', 'easy');
    expect(docOf(reopened)).toEqual(before);
  });

  it('rejects a repeated or old action once the run has moved on', async () => {
    const storage = new FakeStorage();
    const store = makeStore(storage);
    const doc = docOf(await store.open('filmy', 'easy'));
    const letter = [...lettersOf(answerOf(doc))][0];
    const first = await act(store, doc, { type: 'guess', letter });
    const replay = await act(store, doc, { type: 'guess', letter });
    expect(first.kind).toBe('saved');
    expect(replay).toMatchObject({ kind: 'stale', doc: docOf(first) });
    const fresh = docOf(await act(store, docOf(first), { type: 'newRun' }));
    expect(await act(store, doc, { type: 'power', slot: 0 })).toMatchObject({ kind: 'stale' });
    expect(stored(storage)).toEqual(fresh);
  });

  it('does not act on a slot this store has not opened, so a removed word cannot stay playable', async () => {
    const storage = new FakeStorage();
    const a = makeStore(storage);
    const doc = docOf(await a.open('filmy', 'easy'));
    const id = doc.run.current!.word.id;
    const letter = [...lettersOf(answerOf(doc))][0];
    const writes = storage.writes.length;

    const b = makeStore(storage, BANK_WORDS.filter((w) => w.id !== id), 3);
    expect(await b.act('filmy', 'easy', doc, { type: 'guess', letter })).toEqual({ kind: 'stale', doc: null });
    expect(storage.writes).toHaveLength(writes);
    expect(stored(storage)).toEqual(doc);

    // Opening reconciles first; the old identity is then stale and the replacement is playable.
    const migrated = docOf(await b.open('filmy', 'easy'));
    expect(migrated.run.current!.word.id).not.toBe(id);
    expect(await b.act('filmy', 'easy', doc, { type: 'guess', letter })).toMatchObject({ kind: 'stale' });
    const next = [...lettersOf(answerOf(migrated))][0];
    expect(await b.act('filmy', 'easy', migrated, { type: 'guess', letter: next })).toMatchObject({ kind: 'saved' });
  });

  it('rejects a stale second store (another tab): it cannot lower a best or revive a finished run', async () => {
    const storage = new FakeStorage();
    const x = makeStore(storage, BANK_WORDS, 1);
    let doc = docOf(await x.open('filmy', 'easy'));
    doc = await solve(x, doc);
    expect(doc.run.hits).toBe(1);

    const y = makeStore(storage, BANK_WORDS, 2);
    const seenByY = docOf(await y.open('filmy', 'easy'));
    expect(seenByY).toEqual(doc);
    const ended = docOf(await y.act('filmy', 'easy', seenByY, { type: 'abandon' }));
    expect(ended.terminal).toMatchObject({ reason: 'abandoned', hits: 1 });
    expect(ended.best).toEqual({ hits: 1, club: null });

    const late = await x.act('filmy', 'easy', doc, { type: 'continue' });
    expect(late).toEqual({ kind: 'stale', doc: ended });
    expect(stored(storage)).toEqual(ended);
    expect(stored(storage).best).toEqual({ hits: 1, club: null });
  });

  it('a stale result leads back to open: it adopts the stored run and a New run saves (no loop)', async () => {
    const storage = new FakeStorage();
    const x = makeStore(storage, BANK_WORDS, 1);
    const y = makeStore(storage, BANK_WORDS, 2);
    const doc = await solve(x, docOf(await x.open('filmy', 'easy')));
    const ended = docOf(await y.act('filmy', 'easy', docOf(await y.open('filmy', 'easy')), { type: 'abandon' }));

    const late = await x.act('filmy', 'easy', doc, { type: 'continue' });
    expect(late).toEqual({ kind: 'stale', doc: ended });
    // Acting on the returned doc must not bounce back with X's old run.
    expect(await x.act('filmy', 'easy', ended, { type: 'newRun' })).toEqual({ kind: 'stale', doc: null });

    expect(await x.open('filmy', 'easy')).toEqual({ kind: 'terminal', doc: ended, saved: true });
    const fresh = await x.act('filmy', 'easy', ended, { type: 'newRun' });
    expect(fresh).toMatchObject({ kind: 'saved' });
    expect(docOf(fresh).runId).not.toBe(ended.runId);
    expect(stored(storage)).toEqual(docOf(fresh));
  });
});

describe('a second store after a failed write', () => {
  /** X and Y hold one run. X's write fails (a power-up, unsaved); then Y solves and abandons it. */
  async function setup() {
    const storage = new FakeStorage();
    const x = makeStore(storage, BANK_WORDS, 1);
    const y = makeStore(storage, BANK_WORDS, 2);
    const opened = docOf(await x.open('filmy', 'easy'));
    expect(docOf(await y.open('filmy', 'easy'))).toEqual(opened);

    storage.failWrites = true;
    const unsaved = await act(x, opened, { type: 'power', slot: 0 });
    expect(unsaved).toMatchObject({ kind: 'unsaved', cause: 'write-failed' });
    storage.failWrites = false;

    const solved = await solve(y, opened);
    const ended = docOf(await act(y, solved, { type: 'abandon' }));
    expect(ended.terminal).toMatchObject({ reason: 'abandoned', hits: 1 });
    expect(ended.best).toEqual({ hits: 1, club: null });
    return { storage, x, ended, ahead: docOf(unsaved) };
  }

  it('act re-reads after a failed write: the other tab\'s best and finished run are kept', async () => {
    const { storage, x, ended, ahead } = await setup();
    const writes = storage.writes.length;
    expect(await act(x, ahead, { type: 'abandon' })).toEqual({ kind: 'stale', doc: ended });
    expect(storage.writes).toHaveLength(writes);
    expect(stored(storage)).toEqual(ended);
    expect(stored(storage).best).toEqual({ hits: 1, club: null });
  });

  it('a stale act after a failed write leads back to open, then a New run saves', async () => {
    const { storage, x, ended, ahead } = await setup();
    expect(await act(x, ahead, { type: 'abandon' })).toEqual({ kind: 'stale', doc: ended });
    expect(await act(x, ended, { type: 'newRun' })).toEqual({ kind: 'stale', doc: null });
    expect(await x.open('filmy', 'easy')).toEqual({ kind: 'terminal', doc: ended, saved: true });
    const fresh = await act(x, ended, { type: 'newRun' });
    expect(fresh).toMatchObject({ kind: 'saved' });
    expect(stored(storage)).toEqual(docOf(fresh));
  });

  it('a stale act then an unreadable slot: open plays unsaved and never overwrites the ended run', async () => {
    const { storage, x, ended, ahead } = await setup();
    expect(await act(x, ahead, { type: 'abandon' })).toEqual({ kind: 'stale', doc: ended });
    const writes = storage.writes.length;

    storage.unreadable.add(keys.run('filmy', 'easy'));
    expect(await x.open('filmy', 'easy')).toMatchObject({ kind: 'unsaved', cause: 'read-failed' });
    expect(storage.writes).toHaveLength(writes);
    expect(stored(storage)).toEqual(ended);

    storage.unreadable.clear();
    expect(await x.open('filmy', 'easy')).toEqual({ kind: 'terminal', doc: ended, saved: true });
  });

  it('open re-reads after a failed write: it resumes the stored run instead of reviving the finished one', async () => {
    const { storage, x, ended } = await setup();
    const writes = storage.writes.length;
    expect(await x.open('filmy', 'easy')).toEqual({ kind: 'terminal', doc: ended, saved: true });
    expect(storage.writes).toHaveLength(writes);
    expect(stored(storage)).toEqual(ended);
    expect(stored(storage).terminal).not.toBeNull();
    expect(await x.inspect('filmy', 'easy')).toEqual({ kind: 'terminal', doc: ended, unsaved: null });
  });

  it('still retries the unsaved run when nobody else changed storage', async () => {
    const storage = new FakeStorage();
    const store = makeStore(storage);
    const opened = docOf(await store.open('filmy', 'easy'));
    storage.failWrites = true;
    const ahead = docOf(await act(store, opened, { type: 'power', slot: 0 }));
    storage.failWrites = false;

    // The first retry still compares with the revision that is stored, not the unsaved one.
    expect(await store.open('filmy', 'easy')).toMatchObject({ kind: 'saved', source: 'resumed' });
    expect(stored(storage)).toEqual(ahead);

    storage.failWrites = true;
    const again = docOf(await act(store, ahead, { type: 'abandon' }));
    storage.failWrites = false;
    const ended = await act(store, again, { type: 'newRun' }); // `again` is unsaved, nothing else wrote
    expect(ended).toMatchObject({ kind: 'saved' });
    expect(stored(storage)).toEqual(docOf(ended));
  });
});

describe('the last stored revision (base) is tracked on every path', () => {
  /** A store that loaded a run it did not start, then loses one write (a power-up kept only in memory). */
  async function loadedThenFailed() {
    const storage = new FakeStorage();
    const opened = docOf(await makeStore(storage, BANK_WORDS, 1).open('filmy', 'easy'));
    const store = makeStore(storage, BANK_WORDS, 2);
    expect(await store.open('filmy', 'easy')).toMatchObject({ kind: 'saved', source: 'resumed' });
    storage.failWrites = true;
    const ahead = docOf(await act(store, opened, { type: 'power', slot: 0 }));
    storage.failWrites = false;
    return { storage, store, opened, ahead };
  }

  it('a loaded run keeps working after a failed write: act saves', async () => {
    const { storage, store, ahead } = await loadedThenFailed();
    const out = await act(store, ahead, { type: 'abandon' });
    expect(out).toMatchObject({ kind: 'saved' });
    expect(stored(storage)).toEqual(docOf(out));
  });

  it('a loaded run keeps working after a failed write: open keeps the unsaved progress', async () => {
    const { storage, store, ahead } = await loadedThenFailed();
    expect(await store.open('filmy', 'easy')).toEqual({ kind: 'saved', doc: ahead, source: 'resumed' });
    expect(stored(storage)).toEqual(ahead);
  });

  it('after open resumes another tab\'s finished run, a later failed write is still retried, not discarded', async () => {
    const storage = new FakeStorage();
    const x = makeStore(storage, BANK_WORDS, 1);
    const y = makeStore(storage, BANK_WORDS, 2);
    const opened = docOf(await x.open('filmy', 'easy'));
    await y.open('filmy', 'easy');
    storage.failWrites = true;
    await act(x, opened, { type: 'power', slot: 0 }); // x is now unsaved (write-failed)
    storage.failWrites = false;
    const ended = docOf(await act(y, await solve(y, opened), { type: 'abandon' }));
    expect(await x.open('filmy', 'easy')).toEqual({ kind: 'terminal', doc: ended, saved: true });

    storage.failWrites = true;
    const fresh = docOf(await act(x, ended, { type: 'newRun' }));
    storage.failWrites = false;
    expect(await x.open('filmy', 'easy')).toEqual({ kind: 'saved', doc: fresh, source: 'resumed' });
    expect(stored(storage)).toEqual(fresh);
  });

  it('after a read-failed run is replaced by the stored one, a later failed write is still retried', async () => {
    const storage = new FakeStorage();
    const opened = docOf(await makeStore(storage, BANK_WORDS, 1).open('filmy', 'easy'));
    const store = makeStore(storage, BANK_WORDS, 2);
    storage.unreadable.add(key);
    expect(await store.open('filmy', 'easy')).toMatchObject({ kind: 'unsaved', cause: 'read-failed' });
    storage.unreadable.clear();
    expect(await store.open('filmy', 'easy')).toEqual({ kind: 'saved', doc: opened, source: 'resumed' });

    storage.failWrites = true;
    const ahead = docOf(await act(store, opened, { type: 'power', slot: 0 }));
    storage.failWrites = false;
    expect(await store.open('filmy', 'easy')).toEqual({ kind: 'saved', doc: ahead, source: 'resumed' });
    expect(stored(storage)).toEqual(ahead);
  });
});

describe('storage that comes and goes', () => {
  it('keeps a saved run when a later open cannot read storage, and serves it again once storage recovers', async () => {
    const storage = new FakeStorage();
    const store = makeStore(storage);
    let doc = docOf(await store.open('filmy', 'easy'));
    doc = docOf(await act(store, doc, { type: 'power', slot: 0 }));
    const writes = storage.writes.length;

    storage.unreadable.add(key);
    const during = await store.open('filmy', 'easy');
    expect(during).toMatchObject({ kind: 'saved', source: 'resumed' });
    expect(docOf(during)).toEqual(doc);
    expect(await store.inspect('filmy', 'easy')).toEqual({ kind: 'resumable', doc, unsaved: null });
    storage.unreadable.clear();
    expect(docOf(await store.open('filmy', 'easy'))).toEqual(doc);
    expect(storage.writes).toHaveLength(writes);
  });

  it('retries an unsaved run on open and keeps the best from a legacy key that was unreadable before', async () => {
    const storage = new FakeStorage();
    storage.data.set(keys.best('filmy', 'easy'), JSON.stringify({ hits: 8, club: 50 }));
    storage.unreadable.add(key).add(keys.best('filmy', 'easy'));
    const store = makeStore(storage);
    const first = await store.open('filmy', 'easy');
    expect(first).toMatchObject({ kind: 'unsaved', cause: 'read-failed' });
    expect(docOf(first).best).toBeNull();
    expect(await store.open('filmy', 'easy')).toMatchObject({ kind: 'unsaved', cause: 'read-failed' });
    expect(storage.writes).toHaveLength(0);

    storage.unreadable.clear();
    const again = await store.open('filmy', 'easy');
    expect(again).toMatchObject({ kind: 'saved', source: 'resumed' });
    expect(docOf(again).run).toEqual(docOf(first).run);
    expect(docOf(again).best).toEqual({ hits: 8, club: 50 });
    expect(stored(storage)).toEqual(docOf(again));
  });

  it('does not call a run below a recovered best a new best (the recovered best is also the bar at the start)', async () => {
    const storage = new FakeStorage();
    storage.data.set(keys.best('filmy', 'easy'), JSON.stringify({ hits: 8, club: 50 }));
    storage.unreadable.add(key).add(keys.best('filmy', 'easy'));
    const store = makeStore(storage);
    const first = await store.open('filmy', 'easy');
    expect(docOf(first).bestAtStart).toBeNull();

    storage.unreadable.clear();
    let doc = docOf(await store.open('filmy', 'easy'));
    expect(doc.best).toEqual({ hits: 8, club: 50 });
    expect(doc.bestAtStart).toEqual({ hits: 8, club: 50 });
    expect(stored(storage)).toEqual(doc); // the saved document validates (best >= bestAtStart)

    doc = await solve(store, doc);
    doc = docOf(await act(store, doc, { type: 'continue' }));
    const ended = docOf(await act(store, doc, { type: 'abandon' }));
    expect(ended.terminal).toMatchObject({ reason: 'abandoned', hits: 1 });
    expect(ended.best).toEqual({ hits: 8, club: 50 });
    expect(isNewBest(ended)).toBe(false);
  });

  it('keeps the start bar when the unsaved run already ended before the best became readable', async () => {
    const storage = new FakeStorage();
    storage.data.set(keys.best('filmy', 'easy'), JSON.stringify({ hits: 8, club: 50 }));
    storage.unreadable.add(key).add(keys.best('filmy', 'easy'));
    const store = makeStore(storage);
    let doc = docOf(await store.open('filmy', 'easy'));
    doc = await solve(store, doc);
    doc = docOf(await act(store, doc, { type: 'continue' }));
    const ended = docOf(await act(store, doc, { type: 'abandon' }));
    expect(ended.terminal).toBeTruthy();
    expect(isNewBest(ended)).toBe(true); // nothing better is known yet

    storage.unreadable.clear();
    const out = await store.open('filmy', 'easy');
    expect(out).toMatchObject({ kind: 'terminal', saved: true });
    expect(docOf(out).best).toEqual({ hits: 8, club: 50 });
    expect(docOf(out).bestAtStart).toEqual({ hits: 8, club: 50 });
    expect(isNewBest(docOf(out))).toBe(false);
    expect(stored(storage)).toEqual(docOf(out));
  });

  it('still calls a run that beat the recovered best a new best (the bar is the recovered best, not the run score)', async () => {
    const storage = new FakeStorage();
    storage.data.set(keys.best('filmy', 'easy'), JSON.stringify({ hits: 1, club: null }));
    storage.unreadable.add(key).add(keys.best('filmy', 'easy'));
    const store = makeStore(storage);
    let doc = docOf(await store.open('filmy', 'easy'));
    for (let i = 0; i < 2; i += 1) {
      doc = await solve(store, doc);
      doc = docOf(await act(store, doc, { type: 'continue' }));
    }
    const ended = docOf(await act(store, doc, { type: 'abandon' }));
    expect(ended.terminal).toMatchObject({ reason: 'abandoned', hits: 2 });

    storage.unreadable.clear();
    const out = await store.open('filmy', 'easy');
    expect(out).toMatchObject({ kind: 'terminal', saved: true });
    expect(docOf(out).bestAtStart?.hits).toBe(1);
    expect(docOf(out).best?.hits).toBe(2);
    expect(isNewBest(docOf(out))).toBe(true);
    expect(stored(storage)).toEqual(docOf(out));
  });

  it('keeps the start bar it already had when the best it recovers is unreadable or corrupt', async () => {
    const storage = new FakeStorage();
    storage.data.set(keys.best('filmy', 'easy'), JSON.stringify({ hits: 8, club: 50 }));
    storage.unreadable.add(key); // only the run key: the legacy best (8) seeds the start bar
    const store = makeStore(storage);
    const first = await store.open('filmy', 'easy');
    expect(first).toMatchObject({ kind: 'unsaved', cause: 'read-failed' });
    expect(docOf(first).bestAtStart).toEqual({ hits: 8, club: 50 });

    storage.data.set(keys.best('filmy', 'easy'), '{not json');
    storage.unreadable.clear();
    const out = await store.open('filmy', 'easy');
    expect(docOf(out).bestAtStart).toEqual({ hits: 8, club: 50 });
    expect(docOf(out).best).toEqual({ hits: 8, club: 50 });
    expect(stored(storage)).toEqual(docOf(out));
  });

  it('prefers the stored run once an unreadable slot becomes readable and holds one', async () => {
    const elsewhere = new FakeStorage();
    const theirs = docOf(await makeStore(elsewhere, BANK_WORDS, 9).open('filmy', 'easy'));

    const storage = new FakeStorage();
    storage.unreadable.add(key);
    const store = makeStore(storage);
    const mine = docOf(await store.open('filmy', 'easy'));
    expect(mine.runId).not.toBe(theirs.runId);
    storage.data.set(key, elsewhere.data.get(key)!);
    storage.unreadable.clear();

    const out = await store.open('filmy', 'easy');
    expect(out).toMatchObject({ kind: 'saved', source: 'resumed' });
    expect(docOf(out)).toEqual(theirs);
    expect(storage.writes).toHaveLength(0);
  });

  it('retries a failed write when the slot is opened again', async () => {
    const storage = new FakeStorage();
    storage.failWrites = true;
    const store = makeStore(storage);
    const doc = docOf(await store.open('filmy', 'easy'));
    expect(await store.open('filmy', 'easy')).toMatchObject({ kind: 'unsaved', cause: 'write-failed' });
    storage.failWrites = false;
    const out = await store.open('filmy', 'easy');
    expect(out).toMatchObject({ kind: 'saved', source: 'resumed' });
    expect(docOf(out)).toEqual(doc);
    expect(stored(storage)).toEqual(doc);
  });
});

describe('changed word content', () => {
  const without = (id: string) => BANK_WORDS.filter((w) => w.id !== id);

  it('replaces a missing playable word once, refunds, and saves the replacement before it can be rerolled', async () => {
    const storage = new FakeStorage();
    const store = makeStore(storage);
    let doc = docOf(await store.open('filmy', 'easy'));
    doc = docOf(await act(store, doc, { type: 'power', slot: 0 }));
    doc = docOf(await act(store, doc, { type: 'power', slot: 1 }));
    const id = doc.run.current!.word.id;

    const migrated = await makeStore(storage, without(id), 2).open('filmy', 'easy');
    expect(migrated).toMatchObject({ kind: 'saved', source: 'migrated' });
    const next = docOf(migrated);
    expect(next.run.current!.word.id).not.toBe(id);
    expect(next.run.powerUps).toEqual([doc.run.powerUps[0] + 1, doc.run.powerUps[1] + 1, 1, 1]);
    expect(stored(storage)).toEqual(next);

    for (const seed of [3, 4, 5]) {
      const again = await makeStore(storage, without(id), seed).open('filmy', 'easy');
      expect(again).toMatchObject({ kind: 'saved', source: 'resumed' });
      expect(docOf(again)).toEqual(next);
    }
    expect(storage.writes).toHaveLength(4); // open, two powers, one migration
  });

  it('reports an unsaved migration and does not reroll it while the store is open', async () => {
    const storage = new FakeStorage();
    const doc = docOf(await makeStore(storage).open('filmy', 'easy'));
    storage.failWrites = true;
    const store = makeStore(storage, without(doc.run.current!.word.id), 2);
    const out = await store.open('filmy', 'easy');
    expect(out).toMatchObject({ kind: 'unsaved', cause: 'write-failed' });
    expect('migration' in out && out.migration).toBeTruthy();
    expect(docOf(await store.open('filmy', 'easy'))).toEqual(docOf(out));
  });

  it('keeps solved, milestone and lost stages as they were when their word is gone', async () => {
    const storage = new FakeStorage();
    const store = makeStore(storage);
    let doc = docOf(await store.open('filmy', 'easy'));
    const check = async (expected: SlotDoc) => {
      const changed = makeStore(storage, without(expected.run.current!.word.id), 8);
      const out = await changed.open('filmy', 'easy');
      expect(docOf(out)).toEqual(expected);
      expect(storage.writes).toHaveLength(writes);
      return changed;
    };
    doc = await solve(store, doc);
    let writes = storage.writes.length;
    await check(doc); // solved pause
    const afterSolve = doc;
    doc = docOf(await act(store, doc, { type: 'continue' }));
    doc = await solve(store, doc);
    writes = storage.writes.length;
    const changed = await check(doc); // milestone: no second hit or reward
    expect(doc.run.hits).toBe(2);
    expect(afterSolve.run.hits).toBe(1);
    const continued = await changed.act('filmy', 'easy', doc, { type: 'continue' }); // draws exactly once
    expect(continued.kind).toBe('saved');
    expect(docOf(continued).run).toMatchObject({ status: 'playing', hits: 2 });
    expect(docOf(continued).bag.remaining.length).toBe(doc.bag.remaining.length - 1);

    const lost = docOf(await lose(changed, docOf(continued)));
    writes = storage.writes.length;
    const terminal = await makeStore(storage, without(lost.run.current!.word.id), 9).open('filmy', 'easy');
    expect(terminal).toMatchObject({ kind: 'terminal' });
    expect(docOf(terminal)).toEqual(lost);
    expect(storage.writes).toHaveLength(writes);
  });

  it('reports an empty pool for a saved playing word without writing', async () => {
    const storage = new FakeStorage();
    const doc = docOf(await makeStore(storage).open('filmy', 'easy'));
    const writes = storage.writes.length;
    expect(await makeStore(storage, [], 2).open('filmy', 'easy')).toEqual({ kind: 'empty', best: doc.best });
    expect(storage.writes).toHaveLength(writes);
  });
});

describe('telling of saved transitions (#264)', () => {
  function watched(storage: FakeStorage, onSaved = jest.fn<void, [SlotDoc | null, SlotDoc]>()) {
    let n = 0;
    const store = createRunStore({ storage, rng: seededRng(1), content: bankContent(), newRunId: () => `run-${(n += 1)}`, onSaved });
    return { store, onSaved };
  }

  it('tells of a new run once and of each saved action, but not of a resume, a stale or an ignored action', async () => {
    const storage = new FakeStorage();
    const { store, onSaved } = watched(storage);
    const doc = docOf(await store.open('filmy', 'easy'));
    expect(onSaved.mock.calls).toEqual([[null, doc]]);

    await store.open('filmy', 'easy');
    await watched(storage, onSaved).store.open('filmy', 'easy');
    await act(store, doc, { type: 'continue' });
    expect(onSaved).toHaveBeenCalledTimes(1);

    const letter = [...lettersOf(answerOf(doc))][0];
    const next = docOf(await act(store, doc, { type: 'guess', letter }));
    expect(onSaved.mock.calls[1]).toEqual([doc, next]);
    await act(store, doc, { type: 'guess', letter });
    expect(onSaved).toHaveBeenCalledTimes(2);

    const fresh = docOf(await act(store, next, { type: 'newRun' }));
    expect(onSaved.mock.calls[2]).toEqual([next, fresh]);
    expect(fresh.runId).not.toBe(next.runId);
  });

  it('says nothing of a write that fails, nor of the retry that saves it', async () => {
    const storage = new FakeStorage();
    storage.failWrites = true;
    const { store, onSaved } = watched(storage);
    const doc = docOf(await store.open('filmy', 'easy'));
    await act(store, doc, { type: 'power', slot: 0 });
    storage.failWrites = false;
    expect((await store.open('filmy', 'easy')).kind).toBe('saved');
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('saves the action even when the listener throws', async () => {
    const storage = new FakeStorage();
    const { store } = watched(
      storage,
      jest.fn<void, [SlotDoc | null, SlotDoc]>(() => {
        throw new Error('broken');
      }),
    );
    const doc = docOf(await store.open('filmy', 'easy'));
    expect((await act(store, doc, { type: 'power', slot: 0 })).kind).toBe('saved');
    expect(stored(storage).revision).toBe(doc.revision + 1);
  });

  it('is wired to the sender in the app store', async () => {
    await runStore.open('khana', 'classic');
    expect(jest.mocked(track).mock.calls.map(([event]) => event)).toEqual([{ name: 'game_started', facts: { mode: 'classic', category: 'khana' } }]);
  });
});
