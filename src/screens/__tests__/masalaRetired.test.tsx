/**
 * #124: Masala Mix was removed. Its routes and any old link naming it take the normal invalid path
 * (home for a play route, the bad-link screen for a challenge), never a crash. Links to real words
 * still work, because they were always built from the five categories.
 */
import { render, screen } from '@testing-library/react-native';

import ChallengeRoute from '@/app/c/[wordId]';
import PickerRoute from '@/app/play/[theme]';
import RunRoute from '@/app/play/[theme]/[difficulty]';
import { themeCopy } from '@/copy/strings';
import { ALL_WORDS, poolFor } from '@/data/words';
import { isThemeId, THEME_ORDER, THEMES } from '@/themes/themes';

let mockParams: Record<string, string> = {};
const mockRedirect = jest.fn();
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: jest.fn(),
  Redirect: (props: { href: string }) => {
    mockRedirect(props.href);
    return null;
  },
}));
jest.mock('@/hooks/useRun', () => ({
  useRun: () => ({ phase: 'loading', run: null, doc: null }),
}));
jest.mock('@/hooks/useChallengeShare', () => ({
  useChallengeShare: () => ({ share: jest.fn(), prompt: null }),
}));

// The first render on a cold cache loads the whole component graph.
jest.setTimeout(30000);

beforeEach(() => mockRedirect.mockClear());

describe('Masala Mix is gone', () => {
  it('leaves the five categories as the only themes', () => {
    expect(THEME_ORDER).toEqual(['filmy', 'khana', 'safar', 'cricket', 'tyohar']);
    expect(Object.keys(THEMES).sort()).toEqual([...THEME_ORDER].sort());
    expect(Object.keys(themeCopy).sort()).toEqual([...THEME_ORDER].sort());
    expect(isThemeId('masala')).toBe(false);
    expect(isThemeId('adventure')).toBe(false);
  });

  it('draws a theme only from its own category', () => {
    for (const id of THEME_ORDER) {
      expect(poolFor(id, 'easy').every((w) => w.category === id)).toBe(true);
    }
  });

  it('sends the difficulty picker for /play/masala home', async () => {
    mockParams = { theme: 'masala' };
    await render(<PickerRoute />);
    expect(mockRedirect).toHaveBeenCalledWith('/');
  });

  it('sends a run for /play/masala/easy home', async () => {
    mockParams = { theme: 'masala', difficulty: 'easy' };
    await render(<RunRoute />);
    expect(mockRedirect).toHaveBeenCalledWith('/');
    expect(screen.queryByTestId('run-loading')).toBeNull();
  });
});

describe('challenge links after the removal', () => {
  it.each(['masala', 'masala-001', 'MASALA'])('shows the bad-link screen for an old link that names %s', async (wordId) => {
    mockParams = { wordId, from: 'Asha' };
    await render(<ChallengeRoute />);
    expect(screen.getByTestId('challenge-bad-link')).toBeTruthy();
    expect(screen.queryByTestId('challenge-landing')).toBeNull();
  });

  it.each(THEME_ORDER)('still opens a link to a real %s word', async (id) => {
    const word = ALL_WORDS.find((w) => w.category === id)!;
    mockParams = { wordId: word.id, from: 'Asha' };
    await render(<ChallengeRoute />);
    expect(screen.getByTestId('challenge-landing')).toBeTruthy();
  });
});
