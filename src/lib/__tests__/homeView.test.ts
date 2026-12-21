import { a11y, adventure, home } from '@/copy/strings';
import { mixedBank, scopedContent } from '@/game/__tests__/helpers';
import { seededRng } from '@/game/rng';
import type { SlotDoc } from '@/game/runSnapshot';

import { adventureChip, cardView, promptText, runLine, savingOff } from '../homeView';
import type { HomeCard } from '../runController';
import { createRunStore, type RawStorage } from '../runStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const memory = (): RawStorage => {
  const data = new Map<string, string>();
  return { read: async (k) => ({ ok: true, raw: data.get(k) ?? null }), write: async (k, v) => (data.set(k, v), true) };
};

async function docFor(scope: 'filmy' | 'adventure'): Promise<SlotDoc> {
  const store = createRunStore({ storage: memory(), rng: seededRng(1), content: scopedContent(mixedBank()), newRunId: () => 'r1' });
  const out = await store.open(scope, scope === 'adventure' ? 'adventure' : 'classic');
  if (out.kind === 'empty') throw new Error('empty');
  return out.doc;
}

const fresh = (best: HomeCard['best'], mode: HomeCard['mode'] = 'classic'): HomeCard => ({
  scope: mode === 'adventure' ? 'adventure' : 'filmy',
  mode,
  card: { kind: 'fresh', best, terminalRunId: null },
  best,
});

describe('card text', () => {
  it('reads a run with singular lives and hits', async () => {
    const doc = await docFor('filmy');
    doc.run.hits = 1;
    doc.run.livesLost = doc.rules.config.lives[doc.run.difficulty] - 1;
    const card: HomeCard = { scope: 'filmy', mode: 'classic', card: { kind: 'saved', doc, unsaved: null }, best: doc.best };
    expect(runLine(card)).toEqual({ text: '1 hit · 1 life left', spoken: '1 hit, 1 life left', stored: true });
    expect(cardView('Filmy', card).label).toBe('Filmy: run saved, 1 hit, 1 life left');
  });

  it('counts Adventure in Levels, one more than the hits while a word is in play', async () => {
    const doc = await docFor('adventure');
    doc.run.hits = 6;
    const card: HomeCard = { scope: 'adventure', mode: 'adventure', card: { kind: 'saved', doc, unsaved: null }, best: { hits: 11, club: null } };
    expect(runLine(card)?.text).toBe(adventure.run(7, 7));
    expect(cardView('Adventure', card).label).toBe('Adventure: run saved, Level 7, 7 lives left. Best Level 12');
    expect(promptText('Adventure', card)).toMatchObject({
      title: 'Adventure run saved hai',
      line: 'Level 7 · 7 lives left',
      resume: 'Resume Adventure run: Level 7, 7 lives left',
      fresh: 'Start a fresh Adventure run',
    });
  });

  it('says a run that only lives in memory is not saved', async () => {
    const doc = await docFor('filmy');
    const card: HomeCard = { scope: 'filmy', mode: 'classic', card: { kind: 'saved', doc, unsaved: 'write-failed' }, best: null };
    expect(runLine(card)?.stored).toBe(false);
    expect(cardView('Filmy', card).label).toMatch(/^Filmy: run not saved, /);
    expect(promptText('Filmy', card)?.title).toBe(home.promptTitleNotSaved('Filmy'));
    // Saving is off, so the sheet must not promise the best stays safe.
    expect(promptText('Filmy', card)?.note).toBe('Start fresh ends this run.');
    expect(promptText('Filmy', { ...card, card: { kind: 'saved', doc, unsaved: null } })?.note).toBe(
      'Start fresh ends this run. Your best stays safe.',
    );
    expect(adventureChip({ ...card, scope: 'adventure', mode: 'adventure' })).toBe(adventure.chipNotSaved);
  });

  it('shows the best with its club, or not played yet, and no prompt without a run', () => {
    expect(cardView('Khana', fresh({ hits: 23, club: 100 })).best).toBe('Best: 23 hits · 100 Cr');
    expect(cardView('Khana', fresh({ hits: 1, club: null })).label).toBe('Khana: best 1 hit');
    expect(cardView('Khana', fresh(null)).best).toBe(home.noBest);
    expect(cardView('Khana', fresh(null)).label).toBe(`Khana: ${a11y.homeNotPlayed}`);
    expect(promptText('Khana', fresh({ hits: 3, club: null }))).toBeNull();
  });

  it('reads Adventure bests in Levels and gives it a NEW chip only before the first run', () => {
    // A best of 11 hits is a run that died on Level 12, as the flop says.
    expect(cardView('Adventure', fresh({ hits: 11, club: null }, 'adventure')).best).toBe(adventure.best(12));
    expect(cardView('Adventure', fresh({ hits: 11, club: null }, 'adventure')).label).toBe('Adventure: best Level 12');
    expect(adventureChip(fresh(null, 'adventure'))).toBe(adventure.chipNew);
    expect(adventureChip(fresh({ hits: 2, club: null }, 'adventure'))).toBeNull();
  });
});

describe('savingOff', () => {
  it('is true for an unreadable slot or a run only in memory, false otherwise', async () => {
    const doc = await docFor('filmy');
    const ok = fresh(null);
    expect(savingOff([ok])).toBe(false);
    expect(savingOff([ok, { ...ok, card: { kind: 'unavailable', best: null } }])).toBe(true);
    expect(savingOff([{ ...ok, card: { kind: 'saved', doc, unsaved: 'read-failed' } }])).toBe(true);
    expect(savingOff([{ ...ok, card: { kind: 'saved', doc, unsaved: null } }])).toBe(false);
    expect(savingOff([{ ...ok, card: { kind: 'recovery', reason: 'corrupt', best: null } }])).toBe(false);
  });
});
