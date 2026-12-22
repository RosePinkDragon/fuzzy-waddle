/**
 * #211: the run and challenge screens hold a lost word for its own category's time, and take no guess while
 * they do. Safar is listed as 1200 ms here only, to tell it apart from the 900 ms of every category.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import ChallengeRoute from '@/app/c/[wordId]';
import AdventureRoute from '@/app/play/adventure';
import { ALL_WORDS } from '@/data/words';
import { ALPHABET, lettersOf } from '@/game/answer';
import { FLOP_DELAY_BY_CATEGORY } from '@/game/config';
import { mixedBank, scopedContent } from '@/game/__tests__/helpers';
import { seededRng } from '@/game/rng';
import { createRunStore, type RawStorage, type RunStore } from '@/lib/runStore';
import type { RawRead } from '@/lib/storage';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
let mockParams: Record<string, string> = {};
const mockRouter = { push: jest.fn(), replace: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  Redirect: () => null,
}));
let mockInner: RunStore;
jest.mock('@/lib/runStore', () => {
  const actual = jest.requireActual('@/lib/runStore');
  return {
    ...actual,
    runStore: {
      inspect: (...a: unknown[]) => (mockInner.inspect as (...x: unknown[]) => unknown)(...a),
      open: (...a: unknown[]) => (mockInner.open as (...x: unknown[]) => unknown)(...a),
      act: (...a: unknown[]) => (mockInner.act as (...x: unknown[]) => unknown)(...a),
    },
  };
});

jest.setTimeout(40000);

class FakeStorage implements RawStorage {
  data = new Map<string, string>();
  async read(key: string): Promise<RawRead> {
    return { ok: true, raw: this.data.get(key) ?? null };
  }
  async write(key: string, raw: string): Promise<boolean> {
    this.data.set(key, raw);
    return true;
  }
}

const press = (letter: string) => fireEvent.press(screen.getByTestId(`key-${letter}`));
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
const wrongLetters = (answer: string) => ALPHABET.filter((l) => !lettersOf(answer).has(l));

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  FLOP_DELAY_BY_CATEGORY.safar = 1200;
});
afterEach(() => {
  delete FLOP_DELAY_BY_CATEGORY.safar;
  jest.useRealTimers();
});

describe('the hold before the result screen', () => {
  it("follows the word on screen in Adventure, and takes no guess", async () => {
    mockInner = createRunStore({
      storage: new FakeStorage(),
      rng: seededRng(3),
      content: scopedContent(mixedBank(['safar'])),
      newRunId: () => 'run-1',
    });
    const stored = async () => {
      const view = await mockInner.inspect('adventure', 'adventure');
      if (view.kind !== 'resumable' && view.kind !== 'terminal') throw new Error(`no saved run: ${view.kind}`);
      return view.doc;
    };
    await render(<AdventureRoute />);
    await waitFor(() => expect(screen.getByTestId('game-screen')).toBeTruthy());
    const answer = (await stored()).run.current!.word.answer;
    // Adventure runs on 7 lives.
    const wrong = wrongLetters(answer);
    for (const l of wrong.slice(0, 6)) await press(l);
    jest.useFakeTimers();
    await press(wrong[6]);
    await wait(0);
    const lost = await stored();
    expect(lost.run.status).toBe('over');

    await press([...lettersOf(answer)][0]);
    await press(wrong[7]);
    await wait(0);
    expect((await stored()).revision).toBe(lost.revision);

    await wait(1199);
    expect(screen.getByTestId('game-screen')).toBeTruthy();
    expect(screen.queryByTestId('flop-screen')).toBeNull();
    await wait(1);
    expect(screen.getByTestId('flop-screen')).toBeTruthy();
  });

  it.each([
    ['safar', 1200],
    ['filmy', 900],
  ] as const)('holds a lost %s challenge for %i ms', async (category, ms) => {
    const word = ALL_WORDS.find((w) => w.category === category && w.difficulty === 'easy')!;
    mockParams = { wordId: word.id };
    await render(<ChallengeRoute />);
    await fireEvent.press(screen.getByTestId('accept-challenge'));
    // An easy word has 9 lives.
    const wrong = wrongLetters(word.answer);
    for (const l of wrong.slice(0, 8)) await press(l);
    jest.useFakeTimers();
    await press(wrong[8]);
    await wait(ms - 1);
    expect(screen.queryByTestId('challenge-result')).toBeNull();
    await wait(1);
    expect(screen.getByTestId('challenge-result')).toBeTruthy();
  });
});
