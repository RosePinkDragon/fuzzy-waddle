import { ALPHABET, lettersOf } from '../answer';
import { MIGRATION_STEPS, upgradeDoc } from '../runMigration';
import { parseDoc, serializeDoc, RULES_VERSION, SCHEMA_VERSION, type SlotDoc } from '../runSnapshot';
import { reduce, type SessionAction, type SessionEnv } from '../runSession';
import type { Difficulty, RunMode, RunScope } from '../types';
import { emptyBag } from '../shuffleBag';
import { startDoc } from '../runSession';
import { mixedEnv, testEnv } from './helpers';
import { V1_DOCS, V1_GOLDEN } from './v1Fixtures';
import { V2_DOCS } from './v2Fixtures';
import { V3_DOCS, V3_GOLDEN } from './v3Fixtures';

// The fixtures were written by main's startDoc/reduce before schema 2 existed (see v1Fixtures.ts).
// Their ladder is the short test ladder, and the replayed script starts new runs under the live one.
beforeAll(() => {
  process.env.EXPO_PUBLIC_TEST_LADDER = '1';
});
afterAll(() => {
  delete process.env.EXPO_PUBLIC_TEST_LADDER;
});

const TIERS: Difficulty[] = ['easy', 'medium', 'hard'];
const NAMES = Object.keys(V1_DOCS);
const tierOf = (name: string) => name.split('.')[0] as Difficulty;
const open = (name: string): SlotDoc => {
  const r = parseDoc(V1_DOCS[name], 'filmy', tierOf(name));
  if (!r.ok) throw new Error(`${name} did not parse: ${r.detail}`);
  return r.doc;
};

/** What changed between versions: everything else must be as the old build saved it. */
function withoutV2(doc: SlotDoc | Record<string, any>) {
  const { schema, rulesVersion, mode, rules, ...rest } = doc as Record<string, any>;
  const { draw, config, ...oldRules } = rules;
  const { livesBackOnSolve, ...oldConfig } = config;
  return { ...rest, rules: { ...oldRules, config: oldConfig } };
}

describe('v1 documents from main', () => {
  it('covers every state of every tier', () => {
    expect(NAMES).toHaveLength(18);
    for (const t of TIERS) {
      for (const state of ['playing', 'playing-powerups', 'solved', 'milestone', 'over', 'abandoned']) expect(V1_DOCS).toHaveProperty([`${t}.${state}`]);
    }
    const stages = NAMES.map((n) => JSON.parse(V1_DOCS[n]).run.status);
    expect(new Set(stages)).toEqual(new Set(['playing', 'solved', 'milestone', 'over']));
    expect(NAMES.some((n) => JSON.parse(V1_DOCS[n]).terminal?.reason === 'abandoned')).toBe(true);
    expect(NAMES.every((n) => JSON.parse(V1_DOCS[n]).schema === 1 && JSON.parse(V1_DOCS[n]).rulesVersion === 1)).toBe(true);
  });

  it.each(NAMES)('%s opens as the same run, now in its difficulty slot, drawing from the bag', (name) => {
    const v1 = JSON.parse(V1_DOCS[name]);
    const doc = open(name);
    expect(doc.schema).toBe(SCHEMA_VERSION);
    expect(doc.rulesVersion).toBe(RULES_VERSION);
    expect(doc.mode).toBe(doc.difficulty);
    expect(doc.rules.draw).toEqual({ kind: 'bag' });
    expect(doc.rules.config.livesBackOnSolve).toBe(0);
    // The same run, bag, best, bestAtStart, terminal and rules, field for field.
    expect(withoutV2(doc)).toEqual(withoutV2(v1));
    expect(doc.runId).toBe(v1.runId);
    expect(doc.revision).toBe(v1.revision);
  });

  it('keeps power-ups used, a best and the best at the start', () => {
    const doc = open('medium.playing-powerups');
    expect(doc.run.powerUps).not.toEqual(doc.rules.config.startPowerUps);
    expect(doc.run.current!.revealed.length).toBeGreaterThan(0);
    expect(doc.run.current!.undone.length).toBeGreaterThan(0);
    expect(doc.best).toEqual({ hits: 3, club: null });
    expect(doc.bestAtStart).toEqual({ hits: 3, club: null });
  });

  it('opening is in memory only: the stored string is never changed, and a second parse agrees', () => {
    for (const name of NAMES) {
      const raw = V1_DOCS[name];
      const first = parseDoc(raw, 'filmy', tierOf(name));
      expect(raw).toBe(V1_DOCS[name]);
      expect(parseDoc(raw, 'filmy', tierOf(name))).toEqual(first);
    }
  });

  it('saves as the current version and reads back the same way', () => {
    for (const name of NAMES) {
      const doc = open(name);
      const saved = JSON.parse(serializeDoc(doc));
      expect(saved).toMatchObject({ schema: 2, rulesVersion: 4, mode: tierOf(name), rules: { draw: { kind: 'bag' } } });
      const again = parseDoc(serializeDoc(doc), 'filmy', tierOf(name));
      expect(again).toEqual({ ok: true, doc });
    }
  });

  it('is still for its own slot only', () => {
    expect(parseDoc(V1_DOCS['easy.playing'], 'khana', 'easy').ok).toBe(false);
    expect(parseDoc(V1_DOCS['easy.playing'], 'filmy', 'medium').ok).toBe(false);
  });
});

describe('seeded play on v1 documents matches main', () => {
  type Op = 'wrong' | 'solve' | 'continue' | 'abandon' | 'newRun';
  const SCRIPT: Op[] = ['wrong', 'solve', 'continue', 'solve', 'continue', 'solve', 'continue', 'wrong', 'solve', 'continue', 'solve', 'continue', 'solve', 'abandon', 'newRun', 'solve', 'continue', 'solve'];

  const act = (doc: SlotDoc, a: SessionAction, env: SessionEnv): SlotDoc => {
    const r = reduce(doc, a, env);
    if (r.kind !== 'changed') throw new Error(`${a.type} was ${r.kind}`);
    return r.doc;
  };
  const wrongKey = (d: SlotDoc) => {
    const p = d.run.current!;
    return ALPHABET.find((l) => !lettersOf(p.word.answer).has(l) && !p.wrong.includes(l) && !p.removed.includes(l))!;
  };
  const solve = (d: SlotDoc, env: SessionEnv) =>
    [...lettersOf(d.run.current!.word.answer)]
      .filter((l) => !d.run.current!.correct.includes(l))
      .reduce((x, l) => act(x, { type: 'guess', letter: l }, env), d);

  /** The same script the golden sequences were captured with on main. */
  function play(doc: SlotDoc, env: SessionEnv) {
    return SCRIPT.map((op) => {
      doc = op === 'wrong' ? act(doc, { type: 'guess', letter: wrongKey(doc) }, env) : op === 'solve' ? solve(doc, env) : act(doc, { type: op }, env);
      return { op, revision: doc.revision, word: doc.run.current!.word.id, status: doc.run.status, hits: doc.run.hits, bag: doc.bag, runId: doc.runId };
    });
  }

  it.each(TIERS)('%s: the same words, bags, revisions and run ids as main', (tier) => {
    expect(play(open(`${tier}.playing-powerups`), testEnv(7))).toEqual(V1_GOLDEN[tier]);
  });

  it('reaches a boss in every tier, and a refill in Hard', () => {
    for (const tier of TIERS) {
      const steps = V1_GOLDEN[tier];
      expect(steps.some((s) => s.status === 'milestone')).toBe(true);
      if (tier === 'hard') expect(steps.some((s) => s.bag.remaining.length === 0)).toBe(true);
    }
  });

  it('writes current version documents from the first action on', () => {
    const env = testEnv(7);
    const doc = open('easy.playing');
    const r = reduce(doc, { type: 'guess', letter: wrongKey(doc) }, env);
    if (r.kind !== 'changed') throw new Error('ignored');
    const saved = JSON.parse(serializeDoc(r.doc));
    expect(saved).toMatchObject({ schema: 2, rulesVersion: 4, mode: 'easy', runId: doc.runId, revision: doc.revision + 1 });
  });
});

describe('versions this build does not read', () => {
  const v1 = () => JSON.parse(V1_DOCS['medium.playing-powerups']);
  const parse = (value: unknown) => parseDoc(JSON.stringify(value), 'filmy', 'medium');

  it.each([
    ['schema 1 with rules 2', { schema: 1, rulesVersion: 2 }],
    ['schema 2 with rules 1', { schema: 2, rulesVersion: 1 }],
    ['schema 3 with rules 2', { schema: 3, rulesVersion: 2 }],
    ['schema 3 with rules 3', { schema: 3, rulesVersion: 3 }],
    ['schema 2 with rules 5', { schema: 2, rulesVersion: 5 }],
    ['schema 1 with rules 3', { schema: 1, rulesVersion: 3 }],
    ['schema 1 with rules 0', { schema: 1, rulesVersion: 0 }],
    ['a missing schema', { schema: undefined }],
    ['a text schema', { schema: '1' }],
  ])('%s is unsupported, with the best and bag kept', (_name, patch) => {
    const r = parse({ ...v1(), ...patch, best: { hits: 8, club: 50 } });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toBe('unsupported');
      expect(r.salvage.best).toEqual({ hits: 8, club: 50 });
      expect(r.salvage.bag).toEqual(v1().bag);
    }
  });

  it('keeps the better of the best and the best at the start', () => {
    const r = parse({ ...v1(), schema: 7, best: { hits: 2, club: null }, bestAtStart: { hits: 9, club: 50 } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.salvage.best).toEqual({ hits: 9, club: 50 });
  });
});

describe('v1 documents that were corrupt stay corrupt', () => {
  const base = () => JSON.parse(V1_DOCS['easy.playing']);
  const tweak = (fn: (d: any) => void) => {
    const copy = base();
    fn(copy);
    return parseDoc(JSON.stringify(copy), 'filmy', 'easy');
  };

  it('accepts the unmodified document', () => {
    expect(tweak(() => undefined).ok).toBe(true);
  });

  it.each([
    ['rules that are not an object', (d: any) => (d.rules = 'x')],
    ['rules missing', (d: any) => delete d.rules],
    ['no difficulty', (d: any) => delete d.difficulty],
    ['another difficulty', (d: any) => (d.difficulty = 'hard')],
    ['another theme', (d: any) => (d.theme = 'khana')],
    ['a missing run id', (d: any) => delete d.runId],
    ['a negative revision', (d: any) => (d.revision = -1)],
    ['more lives lost than lives', (d: any) => (d.run.livesLost = 99)],
    ['a repeated letter', (d: any) => (d.run.current.correct = ['D', 'D'])],
    ['a bag that still holds the current word', (d: any) => d.bag.remaining.push(d.run.current.word.id)],
    ['a bag whose last word is not the current one', (d: any) => (d.bag.last = 'other')],
    ['a ready stage', (d: any) => (d.run.status = 'ready')],
    ['a best below the best at the start', (d: any) => (d.bestAtStart = { hits: 9, club: null })],
    ['rules missing a setting', (d: any) => delete d.rules.config.removeWrongCount],
    ['a pool of unknown tiers', (d: any) => (d.rules.pool = ['expert'])],
    ['an unsettled terminal outcome', (d: any) => (d.terminal = { reason: 'abandoned', hits: 2, club: null })],
  ])('%s', (_name, fn) => {
    const r = tweak(fn);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('corrupt');
  });

  it('keeps the salvage of a corrupt document', () => {
    const r = tweak((d) => {
      d.run.livesLost = 99;
      d.best = { hits: 6, club: 50 };
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toBe('corrupt');
      expect(r.salvage.best).toEqual({ hits: 6, club: 50 });
      expect(r.salvage.bag).toEqual(base().bag);
    }
  });

  it('is not JSON, an array or empty', () => {
    for (const raw of ['{nope', '[]', 'null', '']) {
      const r = parseDoc(raw, 'filmy', 'easy');
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason).toBe('corrupt');
    }
  });
});

describe('upgradeDoc', () => {
  const deepFreeze = <T>(o: T): T => {
    Object.values(o as object).forEach((v) => typeof v === 'object' && v !== null && deepFreeze(v));
    return Object.freeze(o);
  };

  it('adds only the mode, the draw and no lives back to version 1, and leaves its input alone', () => {
    const v1 = deepFreeze(JSON.parse(V1_DOCS['hard.milestone']));
    const up = upgradeDoc(v1);
    expect(up).toMatchObject({ schema: 2, rulesVersion: 4, mode: 'hard', rules: { config: { livesBackOnSolve: 0 } } });
    expect((up.rules as any).draw).toEqual({ kind: 'bag' });
    expect(withoutV2(up)).toEqual(withoutV2(v1));
    expect(v1.schema).toBe(1);
    expect(v1.rules.draw).toBeUndefined();
  });

  it('takes a 2/2 document to 2/4 by adding only rules.config.livesBackOnSolve = 0', () => {
    for (const name of Object.keys(V2_DOCS)) {
      const v2 = deepFreeze(JSON.parse(V2_DOCS[name]));
      expect(upgradeDoc(v2)).toEqual({
        ...v2,
        rulesVersion: 4,
        rules: { ...v2.rules, config: { ...v2.rules.config, livesBackOnSolve: 0 } },
      });
    }
  });

  it.each([5, [], { config: 'x' }])('leaves rules it cannot add to as they were (%j), for the validator to reject', (rules) => {
    expect(upgradeDoc({ schema: 2, rulesVersion: 2, rules })).toEqual({ schema: 2, rulesVersion: 4, rules });
  });

  it('returns a current document, and any version it has no step for, as it is', () => {
    const current = JSON.parse(serializeDoc(open('easy.solved')));
    expect(upgradeDoc(current)).toBe(current);
    for (const doc of [{ schema: 3, rulesVersion: 2 }, { schema: 3, rulesVersion: 3 }, { schema: 2, rulesVersion: 5 }, { schema: 1, rulesVersion: 2 }, { schema: 2, rulesVersion: 1 }, {}]) {
      expect(upgradeDoc(doc)).toBe(doc);
    }
  });

  it('leaves a current Adventure document as it is', () => {
    const adventure = JSON.parse(serializeDoc(startDoc('adventure', 'adventure', { bag: emptyBag(), best: null }, mixedEnv(3))!));
    expect(adventure).toMatchObject({ schema: 2, rulesVersion: 4, assessment: { history: [] } });
    expect(upgradeDoc(adventure)).toBe(adventure);
    expect(parseDoc(JSON.stringify(adventure), 'adventure', 'adventure').ok).toBe(true);
    expect([SCHEMA_VERSION, RULES_VERSION]).toEqual([2, 4]);
  });

  it('chains its steps one into the next and ends at this build\'s versions', () => {
    const [first] = MIGRATION_STEPS;
    expect(first.from).toEqual({ schema: 1, rulesVersion: 1 });
    MIGRATION_STEPS.slice(1).forEach((step, i) => expect(step.from).toEqual(MIGRATION_STEPS[i].to));
    expect(MIGRATION_STEPS[MIGRATION_STEPS.length - 1].to).toEqual({ schema: SCHEMA_VERSION, rulesVersion: RULES_VERSION });
  });

  it('overwrites a stray mode or draw on a version 1 document, because version 1 ignored them', () => {
    const v1 = JSON.parse(V1_DOCS['easy.playing']);
    v1.mode = 'classic';
    v1.rules.draw = { kind: 'schedule', steps: [{ from: 1, tier: 'hard' }] };
    const r = parseDoc(JSON.stringify(v1), 'filmy', 'easy');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.doc.mode).toBe('easy');
      expect(r.doc.rules.draw).toEqual({ kind: 'bag' });
    }
  });

  it('upgrades the same way every time, even for broken rules, which still fail validation', () => {
    expect(upgradeDoc({ schema: 1, rulesVersion: 1, difficulty: 'easy', rules: 5 })).toEqual({ schema: 2, rulesVersion: 4, difficulty: 'easy', mode: 'easy', rules: 5 });
    expect(upgradeDoc({ schema: 1, rulesVersion: 1, rules: [] })).toMatchObject({ mode: undefined, rules: [] });
  });
});

// Classic and Adventure documents written by main before #183 (see v2Fixtures.ts).
describe('v2 documents from main keep the rules they were saved with', () => {
  const NAMES_V2 = Object.keys(V2_DOCS);
  const slotOf = (name: string): [RunScope, RunMode] =>
    name.startsWith('classic') ? ['filmy', 'classic'] : ['adventure', 'adventure'];
  const envOf = (name: string) => (name.startsWith('classic') ? testEnv(9) : mixedEnv(9));
  const openV2 = (name: string): SlotDoc => {
    const r = parseDoc(V2_DOCS[name], ...slotOf(name));
    if (!r.ok) throw new Error(`${name} did not parse: ${r.detail}`);
    return r.doc;
  };
  const act = (doc: SlotDoc, action: SessionAction, env: SessionEnv): SlotDoc => {
    const r = reduce(doc, action, env);
    if (r.kind !== 'changed') throw new Error(`${action.type} was ${r.kind}`);
    return r.doc;
  };

  it('covers Classic and Adventure, playing and solved, with lives lost', () => {
    expect(NAMES_V2).toEqual(['classic.playing', 'classic.solved', 'adventure.playing', 'adventure.solved']);
    for (const name of NAMES_V2) {
      const v2 = JSON.parse(V2_DOCS[name]);
      expect(v2).toMatchObject({ schema: 2, rulesVersion: 2, run: { livesLost: 3, status: name.split('.')[1] } });
    }
  });

  it.each(NAMES_V2)('%s resumes with chips hidden and no lives won back', (name) => {
    const v2 = JSON.parse(V2_DOCS[name]);
    const doc = openV2(name);
    expect(doc.rules.clues.showChips).toBe(false);
    expect(doc.rules.config.livesBackOnSolve).toBe(0);
    expect(doc.run).toEqual(v2.run);
    expect([doc.runId, doc.revision]).toEqual([v2.runId, v2.revision]);
  });

  it.each(NAMES_V2)('%s keeps its lives lost after moving on, one revision later in the same run', (name) => {
    const env = envOf(name);
    let doc = openV2(name);
    for (const l of lettersOf(doc.run.current!.word.answer)) {
      if (doc.run.status === 'playing' && !doc.run.current!.correct.includes(l)) doc = act(doc, { type: 'guess', letter: l }, env);
    }
    expect(doc.run.status).toBe('solved');
    const next = act(doc, { type: 'continue' }, env);
    expect(next.run.livesLost).toBe(3);
    expect(next.revision).toBe(doc.revision + 1);
    expect(next.runId).toBe(JSON.parse(V2_DOCS[name]).runId);
    expect(parseDoc(serializeDoc(next), ...slotOf(name))).toEqual({ ok: true, doc: next });
  });
});

// Classic and Adventure documents written by main before #31 (see v3Fixtures.ts).
describe('v3 documents from main carry on under the draw they were saved with', () => {
  const NAMES_V3 = Object.keys(V3_DOCS);
  const slotOf = (name: string): [RunScope, RunMode] =>
    name.startsWith('classic') ? ['filmy', 'classic'] : ['adventure', 'adventure'];
  const openV3 = (name: string): SlotDoc => {
    const r = parseDoc(V3_DOCS[name], ...slotOf(name));
    if (!r.ok) throw new Error(`${name} did not parse: ${r.detail}`);
    return r.doc;
  };
  const act = (doc: SlotDoc, action: SessionAction, env: SessionEnv): SlotDoc => {
    const r = reduce(doc, action, env);
    if (r.kind !== 'changed') throw new Error(`${action.type} was ${r.kind}`);
    return r.doc;
  };
  const solve = (doc: SlotDoc, env: SessionEnv) =>
    [...lettersOf(doc.run.current!.word.answer)].reduce(
      (d, letter) => (d.run.status === 'playing' && !d.run.current!.correct.includes(letter) ? act(d, { type: 'guess', letter }, env) : d),
      doc,
    );

  it('covers Classic and Adventure, playing and solved, with Adventure past its calibration on the schedule', () => {
    expect(NAMES_V3).toEqual(['classic.playing', 'classic.solved', 'adventure.playing', 'adventure.solved']);
    for (const name of NAMES_V3) expect(JSON.parse(V3_DOCS[name])).toMatchObject({ schema: 2, rulesVersion: 3, run: { status: name.split('.')[1] } });
    expect(JSON.parse(V3_DOCS['adventure.playing'])).toMatchObject({ run: { hits: 11, livesLost: 3 }, rules: { draw: { after: { kind: 'schedule' } } } });
  });

  it.each(NAMES_V3)('%s opens with only its rules version changed, and on the next save keeps its run id', (name) => {
    const v3 = JSON.parse(V3_DOCS[name]);
    const doc = openV3(name);
    expect(JSON.parse(serializeDoc(doc))).toEqual({ ...v3, rulesVersion: 4 });
    expect(upgradeDoc(v3)).toEqual({ ...v3, rulesVersion: 4 });
  });

  it.each(NAMES_V3)('%s draws the words main drew after it (golden)', (name) => {
    const env = (name.startsWith('classic') ? testEnv : mixedEnv)(4);
    let doc = openV3(name);
    const ids = [doc.run.current!.word.id];
    for (let i = 0; i < 5; i += 1) {
      doc = act(solve(doc, env), { type: 'continue' }, env);
      ids.push(doc.run.current!.word.id);
    }
    expect(ids).toEqual(V3_GOLDEN[name]);
    expect(doc.runId).toBe(JSON.parse(V3_DOCS[name]).runId);
  });
});
