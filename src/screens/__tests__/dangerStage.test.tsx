/** #116: what the game screen does with the danger stage: the last-life sign, the halo and the scene's props. */
import { render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { GameView } from '@/screens/GameView';
import { word } from '@/game/__tests__/helpers';
import { beginWord, guess, startRun, type RunState } from '@/game/run';
import { currentRules, type SavedRules } from '@/game/runSnapshot';
import type { SceneProps, Theme } from '@/themes/types';
import { THEMES } from '@/themes/themes';

let mockReduced = false;
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduced }));
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.setTimeout(30000);

const seen: Pick<SceneProps, 'stage' | 'animate'>[] = [];
function SpyScene({ stage, animate }: SceneProps) {
  seen.push({ stage, animate });
  return null;
}
const theme: Theme = { ...THEMES.filmy, scenes: { ...THEMES.filmy.scenes, Game: SpyScene } };

/** Guesses each letter in turn. */
const type = (state: RunState, letters: string) => letters.split('').reduce<RunState>((r, l) => guess(r, l).run, state);

/** A Classic-like 7-life run on `answer` with `misses` wrong guesses. */
function run(misses: number, answer = 'SHOLAY', isBoss = false): RunState {
  const start = beginWord(startRun('filmy', 'medium'), word(answer), isBoss);
  return type(start, 'BCFJQVW'.slice(0, misses));
}

const view = (state: RunState, rules?: SavedRules) => (
  <GameView
    rules={rules}
    theme={theme}
    run={state}
    mode="run"
    runMode="classic"
    onPress={jest.fn()}
    onPower={jest.fn()}
    powerEnabled={[false, false, false, false]}
    onBack={jest.fn()}
  />
);

const last = () => seen[seen.length - 1];
const halo = () => JSON.stringify(screen.getByTestId('lives-sign-last').props.style).includes('boxShadow');

beforeEach(() => {
  mockReduced = false;
  seen.length = 0;
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe('the game screen by danger stage', () => {
  it('shows the last-life sign at one life only, keeping "1 LEFT"', async () => {
    const hook = await render(view(run(5)));
    expect(screen.queryByTestId('lives-sign-last')).toBeNull();
    await hook.rerender(view(run(6)));
    expect(screen.getByTestId('last-life-tag')).toBeTruthy();
    expect(screen.getByText('1 LEFT')).toBeTruthy();
    expect(screen.getByLabelText(/^1 LEFT/)).toBeTruthy();
    await hook.rerender(view(run(7)));
    expect(screen.queryByTestId('lives-sign-last')).toBeNull();
  });

  it('gives the scene the stage, still on mount and on a new word, animated when lives move', async () => {
    const hook = await render(view(run(3)));
    expect(seen.every((p) => !p.animate && p.stage === 'uneasy')).toBe(true);
    await hook.rerender(view(run(4)));
    expect(last()).toEqual({ stage: 'danger', animate: true });
    await hook.rerender(view(run(1, 'DON')));
    expect(last()).toEqual({ stage: 'calm', animate: false });
  });

  it('reads the max from the rules the run was saved with', async () => {
    const saved = currentRules('medium');
    const five = { ...saved, config: { ...saved.config, lives: { ...saved.config.lives, medium: 5 } } };
    // Five lives left both times: full under the saved rules, two down under the live ones.
    const hook = await render(view(run(0), five));
    expect(last().stage).toBe('calm');
    await hook.rerender(view(run(2)));
    expect(last().stage).toBe('uneasy');
  });

  it('does not animate when the same word comes round again', async () => {
    const first = run(3);
    const hook = await render(view(first));
    await hook.rerender(view(run(4)));
    await hook.rerender(view(type(run(4), 'SHOLAY')));
    expect(last().animate).toBe(true);
    await hook.rerender(view({ ...run(1), hits: 1 }));
    expect(last()).toEqual({ stage: 'calm', animate: false });
  });

  it('holds the stage for a boss word and through the solved pause', async () => {
    const boss = run(6, 'SHOLAY', true);
    const hook = await render(view(boss));
    expect(last().stage).toBe('lastLife');
    // The same lives on an ordinary word, solved: nothing about the stage changes.
    await hook.rerender(view(type({ ...boss, current: { ...boss.current!, isBoss: false } }, 'SHOLAY')));
    expect(last().stage).toBe('lastLife');
    expect(screen.getByTestId('lives-sign-last')).toBeTruthy();
  });

  it('has a still halo only on web under reduce motion', async () => {
    mockReduced = true;
    const phone = await render(view(run(6)));
    expect(halo()).toBe(false);
    await phone.unmount();

    jest.replaceProperty(Platform, 'OS', 'web');
    window.addEventListener ??= jest.fn();
    window.removeEventListener ??= jest.fn();
    const web = await render(view(run(6)));
    expect(halo()).toBe(true);
    mockReduced = false;
    await web.rerender(view(run(6)));
    expect(halo()).toBe(false);
  });
});
