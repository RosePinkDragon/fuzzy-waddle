/** #201: which screens give their scene the word's counts, and which must not. */
import { fireEvent, render, screen } from '@testing-library/react-native';

import ChallengeRoute from '@/app/c/[wordId]';
import { ALL_WORDS } from '@/data/words';
import { word } from '@/game/__tests__/helpers';
import { lettersOf } from '@/game/answer';
import type { SceneFacts } from '@/game/chase';
import { beginWord, guess, startRun, type RunState } from '@/game/run';
import { currentRules } from '@/game/runSnapshot';
import { FlopView } from '@/screens/FlopView';
import { GameView } from '@/screens/GameView';
import { THEMES } from '@/themes/themes';
import type { SceneProps, Theme } from '@/themes/types';

import { acceptChallenge } from './acceptChallenge';

let mockParams: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));
jest.setTimeout(30000);

/** What each scene was last given; `'none'` when it was rendered without facts. */
const seen: Partial<Record<'game' | 'lose', SceneFacts | 'none'>> = {};
function GameSpy({ facts }: SceneProps) {
  seen.game = facts ?? 'none';
  return null;
}
function LoseSpy({ facts }: Pick<SceneProps, 'facts'>) {
  seen.lose = facts ?? 'none';
  return null;
}
const spied = (theme: Theme): Theme => ({ ...theme, scenes: { ...theme.scenes, Game: GameSpy, Lose: LoseSpy } });

beforeEach(() => {
  delete seen.game;
  delete seen.lose;
});
afterEach(() => {
  jest.restoreAllMocks();
});

/** A saved run that started with 8 lives where medium now has 7. */
const saved = currentRules('medium');
const rules = { ...saved, config: { ...saved.config, lives: { ...saved.config.lives, medium: 8 } } };

const type = (run: RunState, letters: string) => [...letters].reduce((r, l) => guess(r, l, undefined, rules.config).run, run);
const begun = beginWord(startRun('cricket', 'medium'), word('SIXER'), false);

describe('the facts a scene gets', () => {
  it('counts the tiles and the wickets of the run on the game screen, by its saved rules', async () => {
    const view = (run: RunState) => (
      <GameView
        theme={spied(THEMES.cricket)}
        run={run}
        rules={rules}
        mode="run"
        runMode="classic"
        onPress={jest.fn()}
        onPower={jest.fn()}
        powerEnabled={[false, false, false, false]}
        onBack={jest.fn()}
      />
    );
    const hook = await render(view(begun));
    expect(seen.game).toEqual({ openTiles: 0, totalTiles: 5, livesLost: 0, maxLives: 8, solved: false });
    await hook.rerender(view(type(begun, 'SXB')));
    expect(seen.game).toEqual({ openTiles: 2, totalTiles: 5, livesLost: 1, maxLives: 8, solved: false });
  });

  it('gives the flop screen the finished score', async () => {
    const lost = type(begun, 'SBCFGHJKM');
    await render(
      <FlopView
        theme={spied(THEMES.cricket)}
        run={lost}
        rules={rules}
        runMode="classic"
        best={null}
        isNewBest={false}
        onRestart={jest.fn()}
        onGoHome={jest.fn()}
        onBack={jest.fn()}
        share={jest.fn()}
      />,
    );
    expect(seen.lose).toEqual({ openTiles: 1, totalTiles: 5, livesLost: 8, maxLives: 8, solved: false });
  });

  it('gives a challenge none on its landing, then the counts in play and on a lost result', async () => {
    const challenged = ALL_WORDS.find((w) => w.category === 'cricket')!;
    jest.replaceProperty(THEMES.cricket, 'scenes', spied(THEMES.cricket).scenes);
    mockParams = { wordId: challenged.id };
    await render(<ChallengeRoute />);
    // The tiles aren't shown yet: a score would give away the letter count.
    expect(seen.game).toBe('none');

    await acceptChallenge();
    expect(seen.game).toMatchObject({ openTiles: 0, livesLost: 0 });

    const inAnswer = lettersOf(challenged.answer);
    const { maxLives } = seen.game as SceneFacts;
    const misses = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].filter((l) => !inAnswer.has(l)).slice(0, maxLives);
    for (const letter of misses) await fireEvent.press(screen.getByTestId(`key-${letter}`));
    // The result replaces the board after the flop delay.
    await screen.findByTestId('challenge-result', undefined, { timeout: 3000 });
    expect(seen.lose).toMatchObject({ openTiles: 0, livesLost: maxLives, maxLives, solved: false });
  });
});
