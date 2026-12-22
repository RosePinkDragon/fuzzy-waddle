/** #193: on a short screen the win and flop scenes shrink to fit, instead of cropping the hero and stamp. */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import { word } from '@/game/__tests__/helpers';
import { beginWord, startRun } from '@/game/run';
import { FlopView } from '@/screens/FlopView';
import { MilestoneView } from '@/screens/MilestoneView';
import { THEMES, THEME_ORDER } from '@/themes/themes';
import type { ThemeId } from '@/game/types';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.setTimeout(30000);

const noop = () => undefined;
const runFor = (id: ThemeId) => ({ ...beginWord(startRun(id, 'medium'), word('DO BIGHA ZAMEEN'), false), hits: 10, lastClub: null });

const VIEWS = {
  win: (id: ThemeId) => <MilestoneView theme={THEMES[id]} run={runFor(id)} runMode="classic" onKeepPlaying={noop} onBack={noop} share={noop} />,
  flop: (id: ThemeId) => (
    <FlopView theme={THEMES[id]} run={runFor(id)} runMode="classic" best={null} isNewBest={false} onRestart={noop} onGoHome={noop} onBack={noop} share={noop} />
  ),
};

/** Art rows, and the border the theme puts round each scene. */
const SCENES = [
  { name: 'win', artHeight: 200, lift: 6, border: (id: ThemeId) => THEMES[id].scene.win.border?.width ?? 0 },
  { name: 'flop', artHeight: 220, lift: 0, border: (id: ThemeId) => THEMES[id].scene.lose.border?.width ?? 0 },
] as const;

const styleOf = (testID: string) => (StyleSheet.flatten(screen.getByTestId(testID).props.style) ?? {}) as ViewStyle;
/** Gives the scene a room of this size, as layout would on a device. */
const layout = (testID: string, height: number) =>
  fireEvent(screen.getByTestId(testID), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 366, height } } });

describe.each(SCENES)('the $name scene', ({ name, artHeight, lift, border }) => {
  const scene = `${name}-scene`;

  it.each(THEME_ORDER)('shrinks %s art and stamp together when the box is short', async (id) => {
    await render(VIEWS[name](id));
    await layout(scene, 134);
    const edge = 2 * border(id);
    const width = 366 - edge;
    const full = Math.min((width * artHeight) / 366, artHeight - edge);
    const scale = (134 - edge) / full;
    // The narrower box has the full picture's shape, so no art row is cropped.
    expect(styleOf(`${scene}-box`).width).toBeCloseTo(width * scale + edge, 5);
    expect(styleOf(`${scene}-overlay`)).toMatchObject({ width, height: full, transform: [{ scale }] });
    // The win stamp sits a little higher, so its tilted corner stays inside.
    expect(styleOf(`${scene}-overlay`).top).toBeCloseTo(-lift * scale, 5);
  });

  it('is left as it was when the box is full height', async () => {
    await render(VIEWS[name]('filmy'));
    await layout(scene, artHeight);
    expect(styleOf(`${scene}-box`).width).toBeUndefined();
    expect(styleOf(`${scene}-overlay`).transform).toBeUndefined();
  });
});
