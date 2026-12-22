/** The beats and buzzes of a challenge word (#116). Its max lives are the word tier's. */
import { act, renderHook } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';

import { ALPHABET, lettersOf } from '@/game/answer';
import { word } from '@/game/__tests__/helpers';
import { UNDO } from '@/game/powerUps';
import { livesLeft } from '@/game/run';

import { useChallenge } from '../useChallenge';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium', Heavy: 'heavy' },
}));

// Hard has five lives. The space and the digit are never guessed and cost nothing.
const WORD = word('DON 2', 'hard');
const MISSES = ALPHABET.filter((l) => !lettersOf(WORD.answer).has(l));

it('fires lastLife, relief and fail once each, with the stronger buzz on the last life', async () => {
  const hook = await renderHook(() => useChallenge(WORD));
  const game = () => hook.result.current;
  const press = (l: string) => act(async () => game().press(l));

  for (const l of MISSES.slice(0, 3)) await press(l);
  expect(game().beat).toBeNull();
  jest.mocked(Haptics.impactAsync).mockClear();
  await press(MISSES[3]);
  expect(livesLeft(game().run)).toBe(1);
  expect(game().beat).toEqual({ kind: 'lastLife', n: 1 });
  expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
  expect(Haptics.impactAsync).toHaveBeenCalledWith('heavy');

  await act(async () => game().usePower(UNDO));
  expect(game().beat).toEqual({ kind: 'relief', n: 2 });
  await press(MISSES[4]);
  expect(game().beat).toEqual({ kind: 'lastLife', n: 3 });
  await press(MISSES[5]);
  expect(game().run.status).toBe('over');
  expect(game().beat).toEqual({ kind: 'fail', n: 4 });
});
