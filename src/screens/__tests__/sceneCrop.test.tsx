/** #188: on a short screen, a living scene keeps its rows (the hero's head and hands); art without rows to keep is as before. */
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import * as ScreenModule from '@/components/Screen';
import { word } from '@/game/__tests__/helpers';
import { beginWord, startRun } from '@/game/run';
import { GameView } from '@/screens/GameView';
import { THEMES } from '@/themes/themes';
import type { ThemeId } from '@/game/types';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.setTimeout(30000);

const show = (id: ThemeId) =>
  render(
    <GameView
      theme={THEMES[id]}
      run={beginWord(startRun(id, 'medium'), word('KAL HO NAA HO'), false)}
      mode="run"
      runMode="classic"
      onPress={jest.fn()}
      onPower={jest.fn()}
      powerEnabled={[false, false, false, false]}
      onBack={jest.fn()}
    />,
  );

/** The smallest height the art is given inside the scene box, if any. */
const keptHeights = () => {
  const found: number[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    const { props, children } = node as { props: { style?: object }; children: unknown[] | null };
    const min = (StyleSheet.flatten(props.style) as { minHeight?: number; position?: string } | undefined) ?? {};
    if (min.position === 'absolute' && min.minHeight) found.push(min.minHeight);
    children?.forEach(walk);
  };
  walk(screen.toJSON());
  return found;
};

/** The screen column's gap: the one style with both a top padding and a gap. */
const columnOf = (node: unknown): number | undefined => {
  if (!node || typeof node !== 'object') return undefined;
  const { props, children } = node as { props: { style?: object }; children: unknown[] | null };
  const style = (StyleSheet.flatten(props.style) ?? {}) as { paddingTop?: number; gap?: number };
  if (style.paddingTop !== undefined && style.gap !== undefined) return style.gap;
  return children?.map(columnOf).find((gap) => gap !== undefined);
};

beforeEach(() => {
  jest.spyOn(ScreenModule, 'useScreenSize').mockReturnValue({ width: 390, height: 700, contentWidth: 366, compact: true });
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe('the game scene on a short screen', () => {
  // Filmy's 3px border leaves 360px of art for 366 units and Tyohar's 1px leaves 364; the others have none.
  it.each([
    ['filmy', 360, 74],
    ['khana', 366, 62],
    ['safar', 366, 74],
    ['cricket', 366, 74],
    ['tyohar', 364, 74],
  ] as const)('draws %s art (%i px wide) tall enough to hold everything from row %i down', async (id, width, row) => {
    await show(id);
    expect(keptHeights()).toEqual([expect.closeTo(((200 - row) * width) / 366, 5)]);
  });

  it('leaves art with no rows to keep cropping as before', async () => {
    jest.replaceProperty(THEMES.khana.scenes, 'gameKeepTop', undefined);
    await show('khana');
    expect(keptHeights()).toEqual([]);
  });

  it('tightens the gap between blocks only for a theme with rows to keep', async () => {
    const columnGap = async (id: ThemeId) => {
      const view = await show(id);
      const gap = columnOf(screen.toJSON());
      await view.unmount();
      return gap;
    };
    expect(await columnGap('filmy')).toBe(6);
    expect(await columnGap('cricket')).toBe(6);
    expect(await columnGap('khana')).toBe(6);
    jest.replaceProperty(THEMES.khana.scenes, 'gameKeepTop', undefined);
    expect(await columnGap('khana')).toBe(8);
  });
});
