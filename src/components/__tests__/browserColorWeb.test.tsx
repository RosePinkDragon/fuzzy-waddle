/**
 * The web page colour, driven by the real stack navigator and the real `Screen`, on a stand-in
 * `document`. Jest resolves native files, so the web piece is swapped in here.
 */
import { act } from '@testing-library/react-native';
import { router, Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { useEffect, useState } from 'react';

import { DEFAULT_TRANSITION } from '@/themes/motion';
import { THEMES } from '@/themes/themes';
import type { ThemeId } from '@/game/types';

import { Screen } from '../Screen';

jest.mock('../BrowserColor', () => jest.requireActual('../BrowserColor.web'));
jest.mock('@/themes/scenes/filmy/FilmyGame', () => ({ FilmyGame: () => null, filmyGameLabel: () => '' }));
jest.mock('@/themes/scenes/cricket/CricketGame', () => ({
  CricketGame: () => null,
  cricketGameLabel: () => '',
  cricketLoseLabel: () => '',
  cricketStatus: () => null,
}));
jest.mock('@/themes/scenes/cricket/CricketFail', () => ({ CricketFlop: () => null }));
jest.mock('@/themes/scenes/cricket/CricketGround', () => ({ CricketStadium: () => null }));
jest.mock('@/themes/scenes/khana/KhanaGame', () => ({ KhanaGame: () => null, KhanaBackdrop: () => null, khanaGameLabel: () => '' }));
jest.mock('@/themes/scenes/khana/KhanaFail', () => ({ KhanaFlop: () => null }));
jest.mock('@/themes/scenes/safar/SafarGame', () => ({ SafarGame: () => null, safarGameLabel: () => '' }));
jest.mock('@/themes/scenes/safar/SafarFail', () => ({ SafarFlop: () => null }));
jest.mock('@/themes/scenes/safar/SafarValley', () => ({ SafarBackdrop: () => null }));
jest.mock('@/themes/scenes/tyohar/TyoharGame', () => ({ TyoharGame: () => null, tyoharGameLabel: () => '' }));
jest.mock('@/themes/scenes/tyohar/Mohalla', () => ({ TyoharBackdrop: () => null }));
jest.mock('@/themes/scenes/tyohar/TyoharFail', () => ({ TyoharFlop: () => null }));
jest.mock('@/themes/scenes/tyohar/Fireworks', () => ({ TyoharSky: () => null }));

jest.setTimeout(40000);

const html = { style: { backgroundColor: '' } };
const body = { style: { backgroundColor: '' } };
let themeColor = '';
const meta = { setAttribute: (_: string, value: string) => void (themeColor = value) };

beforeAll(() => {
  Object.defineProperty(globalThis, 'document', {
    value: { documentElement: html, body, querySelectorAll: () => [meta] },
    configurable: true,
    writable: true,
  });
});
afterAll(() => {
  delete (globalThis as { document?: unknown }).document;
});

/** The page's background, checked to be the same on html, body and theme-color. */
function pageColor(): string {
  expect(body.style.backgroundColor).toBe(html.style.backgroundColor);
  expect(themeColor).toBe(html.style.backgroundColor);
  return html.style.backgroundColor;
}
const bg = (id: ThemeId) => THEMES[id].colors.bg;

let setAdventure: (id: ThemeId) => void;
function Adventure() {
  const [id, setId] = useState<ThemeId>('cricket');
  useEffect(() => {
    setAdventure = setId;
  }, []);
  return <Screen theme={THEMES[id]}>{null}</Screen>;
}

const layout = {
  _layout: () => <Stack />,
  // Like the home, which has no `Screen` and takes the default.
  index: () => null,
  safar: () => <Screen theme={THEMES.safar}>{null}</Screen>,
  adventure: Adventure,
};

/** Makes a move and waits past its swap, when the colour follows (#257). */
const go = async (move: () => void) => {
  await act(async () => move());
  await act(async () => void jest.advanceTimersByTime(DEFAULT_TRANSITION.betweenThemes.swapMs));
};

describe('the page colour on web', () => {
  it('follows the screen on show, forward and back, and returns to the default', async () => {
    await renderRouter(layout, { initialUrl: '/' });
    await go(() => router.push('/safar'));
    expect(pageColor()).toBe(bg('safar'));
    await go(() => router.push('/adventure'));
    expect(pageColor()).toBe(bg('cricket'));
    await go(() => router.back());
    expect(pageColor()).toBe(bg('safar'));
    await go(() => router.back());
    expect(pageColor()).toBe(bg('filmy'));
  });

  it("changes with the screen's swap, not as the move starts (#257)", async () => {
    await renderRouter(layout, { initialUrl: '/' });
    await go(() => undefined);
    await act(async () => router.push('/safar'));
    await act(async () => void jest.advanceTimersByTime(DEFAULT_TRANSITION.betweenThemes.swapMs - 1));
    expect(pageColor()).toBe(bg('filmy'));
    await act(async () => void jest.advanceTimersByTime(1));
    expect(pageColor()).toBe(bg('safar'));
  });

  it('follows a theme change on the same screen, and a replace', async () => {
    await renderRouter(layout, { initialUrl: '/adventure' });
    await go(() => undefined);
    expect(pageColor()).toBe(bg('cricket'));
    await go(() => setAdventure('tyohar'));
    expect(pageColor()).toBe(bg('tyohar'));
    await go(() => router.replace('/safar'));
    expect(pageColor()).toBe(bg('safar'));
    await go(() => router.replace('/'));
    expect(pageColor()).toBe(bg('filmy'));
  });
});
