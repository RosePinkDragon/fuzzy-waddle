/**
 * Classic and Adventure documents show levels (#166): "Level N" under the category in the header, "Level N
 * cleared" and "Play Level N+1" on a win, "Run over · Level N" on a flop. A difficulty document keeps the
 * hits copy. The routes do not open these documents yet (#168), so the screens get a saved document here.
 */
import { render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { ThemeProvider } from '@/components/ThemeContext';
import { GAME_NAME, level, ui } from '@/copy/strings';
import { testEnv, mixedEnv } from '@/game/__tests__/helpers';
import { clubLong } from '@/game/milestones';
import { startDoc, type SessionEnv } from '@/game/runSession';
import type { SlotDoc } from '@/game/runSnapshot';
import { emptyBag } from '@/game/shuffleBag';
import type { CategoryId, RunMode, RunScope } from '@/game/types';
import { THEMES } from '@/themes/themes';

import { FlopView } from '../FlopView';
import { GameView } from '../GameView';
import { MilestoneView } from '../MilestoneView';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }), Redirect: () => null }));
jest.setTimeout(30000);

const noop = () => undefined;

/** A started document for a slot, its word set to `category` so the Adventure header has a known category. */
function docFor(scope: RunScope, mode: RunMode, category: CategoryId, patch: Partial<SlotDoc['run']> = {}): SlotDoc {
  const env: SessionEnv = scope === 'adventure' ? mixedEnv(1) : testEnv(1);
  const doc = startDoc(scope, mode, { bag: emptyBag(), best: null }, env);
  if (!doc) throw new Error('empty pool');
  const run = { ...doc.run, ...patch, current: { ...doc.run.current!, word: { ...doc.run.current!.word, category } } };
  return { ...doc, run };
}

const classic = (patch: Partial<SlotDoc['run']> = {}) => docFor('filmy', 'classic', 'filmy', patch);
const adventure = (patch: Partial<SlotDoc['run']> = {}) => docFor('adventure', 'adventure', 'safar', patch);
const difficulty = (patch: Partial<SlotDoc['run']> = {}) => docFor('filmy', 'easy', 'filmy', patch);

function show(doc: SlotDoc, el: (doc: SlotDoc, theme: (typeof THEMES)[CategoryId]) => ReactElement) {
  const theme = THEMES[doc.run.current!.word.category];
  return render(<ThemeProvider value={theme}>{el(doc, theme)}</ThemeProvider>);
}

const game = (doc: SlotDoc, theme: (typeof THEMES)[CategoryId]) => (
  <GameView theme={theme} run={doc.run} runMode={doc.mode} mode="run" onPress={noop} onPower={noop} powerEnabled={[true, true, true, true]} onBack={noop} />
);
const milestone = (doc: SlotDoc, theme: (typeof THEMES)[CategoryId]) => (
  <MilestoneView theme={theme} run={doc.run} runMode={doc.mode} onKeepPlaying={noop} onBack={noop} share={noop} />
);
function flop(best: { hits: number; club: number | null } | null = null, isNewBest = false) {
  return function renderFlop(doc: SlotDoc, theme: (typeof THEMES)[CategoryId]) {
    return <FlopView theme={theme} run={doc.run} runMode={doc.mode} best={best} isNewBest={isNewBest} onRestart={noop} onChangeDifficulty={noop} onBack={noop} share={noop} />;
  };
}

describe('the game header', () => {
  it('reads FILMY over Level N in Classic, with the level one above the hits', async () => {
    await show(classic({ hits: 18 }), game);
    expect(screen.getByText('FILMY')).toBeTruthy();
    expect(screen.getByText('Level 19')).toBeTruthy();
    expect(screen.queryByText(/hits?$/)).toBeNull();
  });

  it('reads ADVENTURE · SAFAR over Level N in Adventure, from the word on screen', async () => {
    await show(adventure({ hits: 18 }), game);
    expect(screen.getByText('ADVENTURE · SAFAR')).toBeTruthy();
    expect(screen.getByText('Level 19')).toBeTruthy();
    expect(screen.getByLabelText('Adventure, Safar')).toBeTruthy();
  });

  it('starts at Level 1 with no hits', async () => {
    await show(classic(), game);
    expect(screen.getByText('Level 1')).toBeTruthy();
  });

  it('keeps the level of the solved word while it is shown', async () => {
    await show(classic({ hits: 5, status: 'solved' }), game);
    expect(screen.getByText('Level 5')).toBeTruthy();
  });

  it('keeps the difficulty and hits header for a difficulty document', async () => {
    await show(difficulty({ hits: 18 }), game);
    expect(screen.getByText('FILMY')).toBeTruthy();
    expect(screen.getByText('Easy · 18 hits')).toBeTruthy();
    expect(screen.queryByText(/Level/)).toBeNull();
  });

  it('keeps the difficulty header when no mode is passed', async () => {
    const doc = classic({ hits: 4 });
    const theme = THEMES.filmy;
    await render(
      <ThemeProvider value={theme}>
        <GameView theme={theme} run={doc.run} mode="run" onPress={noop} onPower={noop} powerEnabled={[true, true, true, true]} onBack={noop} />
      </ThemeProvider>,
    );
    expect(screen.queryByText(/Level/)).toBeNull();
  });
});

describe('the win screen', () => {
  const won = { hits: 20, status: 'milestone' as const };

  it('reads Level N cleared, Play Level N+1 and the Classic footer', async () => {
    const doc = classic(won);
    await show({ ...doc, run: { ...doc.run, lastClub: { index: 0, crore: 100, hits: 20 } } }, milestone);
    expect(screen.getByText('FILMY')).toBeTruthy();
    expect(screen.getByText('Level 20 cleared')).toBeTruthy();
    expect(screen.getByText('Play Level 21')).toBeTruthy();
    expect(screen.queryByText(ui.keepPlaying)).toBeNull();
    expect(screen.getByText(`${GAME_NAME} · Filmy · Level 20`)).toBeTruthy();
    expect(screen.getByLabelText(`${GAME_NAME}, Filmy, Level 20`)).toBeTruthy();
  });

  it('reads the Adventure label and footer', async () => {
    const doc = adventure(won);
    await show({ ...doc, run: { ...doc.run, lastClub: { index: 0, crore: 100, hits: 20 } } }, milestone);
    expect(screen.getByText('ADVENTURE · SAFAR')).toBeTruthy();
    expect(screen.getByText('Level 20 cleared')).toBeTruthy();
    expect(screen.getByText('Play Level 21')).toBeTruthy();
    expect(screen.getByText(`${GAME_NAME} · Adventure · Level 20`)).toBeTruthy();
    expect(screen.getByLabelText(`${GAME_NAME}, Adventure, Level 20`)).toBeTruthy();
  });

  it('keeps Keep playing and the difficulty footer for a difficulty document', async () => {
    const doc = difficulty(won);
    await show({ ...doc, run: { ...doc.run, lastClub: { index: 0, crore: 100, hits: 20 } } }, milestone);
    expect(screen.getByText('Easy · 20 hits')).toBeTruthy();
    expect(screen.getByText(ui.keepPlaying)).toBeTruthy();
    expect(screen.getByText(`${GAME_NAME} · Filmy · Easy`)).toBeTruthy();
    expect(screen.queryByText(/Level/)).toBeNull();
  });
});

describe('the flop screen', () => {
  const lost = { hits: 24, livesLost: 7, status: 'over' as const };

  it('reads Run over · Level N, shows Levels in Adventure and the fresh-run sublabel', async () => {
    await show(adventure(lost), flop({ hits: 41, club: 200 }));
    expect(screen.getByText('ADVENTURE · SAFAR')).toBeTruthy();
    expect(screen.getByText('Run over · Level 25')).toBeTruthy();
    expect(screen.getByText('YOUR BEST · ADVENTURE')).toBeTruthy();
    expect(screen.getByLabelText('Your best, Adventure')).toBeTruthy();
    expect(screen.getByText('Level 25')).toBeTruthy();
    expect(screen.getByText('Level 42')).toBeTruthy();
    expect(screen.getByText(level.freshRun)).toBeTruthy();
    expect(screen.queryByText(ui.newRandomRun)).toBeNull();
  });

  it('keeps hits for This run and the best in Classic, with the category in the label', async () => {
    await show(classic(lost), flop({ hits: 41, club: 200 }));
    expect(screen.getByText('FILMY')).toBeTruthy();
    expect(screen.getByText('Run over · Level 25')).toBeTruthy();
    expect(screen.getByText('YOUR BEST · FILMY')).toBeTruthy();
    expect(screen.getByLabelText('Your best, Filmy')).toBeTruthy();
    expect(screen.getByText('24 hits')).toBeTruthy();
    expect(screen.getByText('41 hits')).toBeTruthy();
    expect(screen.getByText(level.freshRun)).toBeTruthy();
    expect(screen.getByText(clubLong({ crore: 200 }))).toBeTruthy();
  });

  it('shows Level 1 for a run lost with no hits and no best', async () => {
    await show(adventure({ hits: 0, livesLost: 7, status: 'over' }), flop());
    expect(screen.getByText('Run over · Level 1')).toBeTruthy();
    expect(screen.getAllByText('Level 1')).toHaveLength(2);
  });

  it('says New best! instead of the best label when the run is the best', async () => {
    await show(adventure(lost), flop({ hits: 24, club: null }, true));
    expect(screen.getByText('NEW BEST!')).toBeTruthy();
    expect(screen.queryByText('YOUR BEST · ADVENTURE')).toBeNull();
  });

  it('keeps the difficulty copy for a difficulty document', async () => {
    await show(difficulty(lost), flop({ hits: 41, club: null }));
    expect(screen.getByText('Easy · Run over')).toBeTruthy();
    expect(screen.getByText('YOUR BEST · EASY')).toBeTruthy();
    expect(screen.getByText('24 hits')).toBeTruthy();
    expect(screen.getByText(ui.newRandomRun)).toBeTruthy();
    expect(screen.queryByText(/Level/)).toBeNull();
  });
});
