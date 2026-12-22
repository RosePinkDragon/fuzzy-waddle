/** #204: a screen reader hears "All out" and the score once, as the last wicket falls. */
import { render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';

import { chase } from '@/copy/strings';
import { word } from '@/game/__tests__/helpers';
import { chaseScore, sceneFacts } from '@/game/chase';
import { beginWord, guess, startRun, type RunState } from '@/game/run';
import { FlopView } from '@/screens/FlopView';
import { GameView } from '@/screens/GameView';
import { THEMES } from '@/themes/themes';
import type { Theme } from '@/themes/types';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.setTimeout(30000);

const type = (run: RunState, letters: string) => [...letters].reduce((r, l) => guess(r, l).run, run);
const begun = beginWord(startRun('cricket', 'medium'), word('SIXER'), false);
const lastLife = type(begun, 'SBCFGHJ');
const lost = type(lastLife, 'K');
const said = chase.allOutA11y(chaseScore(sceneFacts(lost)!));

const view = (state: RunState, theme: Theme = THEMES.cricket) => (
  <GameView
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
const status = () => screen.getByTestId('scene-status');

const os = Platform.OS;
let announce: jest.SpyInstance;
beforeEach(() => {
  announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  // The preset's own is a mock already, which keeps its calls.
  announce.mockClear();
});
afterEach(() => {
  Platform.OS = os;
  jest.restoreAllMocks();
});

describe('the scene status line', () => {
  it('is there and empty while the chase is on, then says all out and the score once', async () => {
    Platform.OS = 'ios';
    const hook = await render(view(lastLife));
    expect(status().props.role).toBe('status');
    expect(screen.queryByText(said)).toBeNull();
    await hook.rerender(view(lost));
    await hook.rerender(view({ ...lost }));
    expect(screen.getAllByText(said)).toHaveLength(1);
    expect(said).toContain('All out');
    expect(said).toContain('for 7');
    expect(announce.mock.calls).toEqual([[said]]);
  });

  it('leaves the announcing to the live region off iOS', async () => {
    Platform.OS = 'android';
    const hook = await render(view(lastLife));
    await hook.rerender(view(lost));
    expect(status().props.accessibilityLiveRegion).toBe('polite');
    expect(screen.getByText(said)).toBeTruthy();
    expect(announce).not.toHaveBeenCalled();
  });

  it('says nothing for a run that was already lost, or in a theme with no score', async () => {
    Platform.OS = 'ios';
    const hook = await render(view(lost));
    expect(screen.queryByText(said)).toBeNull();
    await hook.unmount();
    const filmy = await render(view(lastLife, THEMES.filmy));
    await filmy.rerender(view(lost, THEMES.filmy));
    expect(screen.queryByText(said)).toBeNull();
    expect(announce).not.toHaveBeenCalled();
  });
});

describe('the flop screen', () => {
  const flop = (theme: Theme) => (
    <FlopView
      theme={theme}
      run={lost}
      runMode="classic"
      best={null}
      isNewBest={false}
      onRestart={jest.fn()}
      onGoHome={jest.fn()}
      onBack={jest.fn()}
      share={jest.fn()}
    />
  );
  const stampBox = () => JSON.stringify(screen.toJSON()).includes('"bottom":"58%"');

  it('names the picture and its score, with the stamp up in the sky for Cricket only', async () => {
    const hook = await render(flop(THEMES.cricket));
    expect(screen.getByLabelText(`${chase.bowledPicture} ${said}`)).toBeTruthy();
    expect(stampBox()).toBe(true);
    await hook.rerender(flop(THEMES.filmy));
    expect(screen.getByLabelText(THEMES.filmy.scenes.labels.lose)).toBeTruthy();
    expect(stampBox()).toBe(false);
  });
});
