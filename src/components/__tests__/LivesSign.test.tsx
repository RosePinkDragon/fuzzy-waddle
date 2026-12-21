import { render, screen, within } from '@testing-library/react-native';
import Svg from 'react-native-svg';

import { ui } from '@/copy/strings';
import { lifeMarks } from '@/game/difficulty';
import { DiyaRow } from '@/themes/scenes/DiyaRow';
import { THEME_ORDER, THEMES } from '@/themes/themes';

import { LivesSign } from '../LivesSign';
import { ThemeProvider } from '../ThemeContext';

jest.setTimeout(30000);

const sign = (theme: (typeof THEMES)[keyof typeof THEMES], marks: ReturnType<typeof lifeMarks>, left: number) => (
  <ThemeProvider value={theme}>
    <LivesSign marks={marks} left={left} />
  </ThemeProvider>
);

/** The letters on a letters sign, left to right. */
function letters() {
  return screen.getAllByTestId('life-mark').map((n) => String(within(n).getAllByText(/./)[0].props.children));
}

describe('the lives sign for a 7-life run', () => {
  it.each(THEME_ORDER)('shows 7 marks, none locked, in %s', async (id) => {
    await render(sign(THEMES[id], lifeMarks('medium', 0, 7), 7));
    expect(screen.getAllByTestId('life-mark')).toHaveLength(7);
    // The label says "locked" only when a mark is.
    expect(screen.getByLabelText(ui.livesLeft(7))).toBeTruthy();
  });

  it.each(THEME_ORDER)('keeps 7 marks and no locked marks after losses in %s', async (id) => {
    await render(sign(THEMES[id], lifeMarks('medium', 3, 7), 4));
    expect(screen.getAllByTestId('life-mark')).toHaveLength(7);
    expect(screen.getByLabelText(ui.livesLeft(4))).toBeTruthy();
  });

  it('reads PICTURE on Filmy', async () => {
    await render(sign(THEMES.filmy, lifeMarks('medium', 0, 7), 7));
    expect(letters().join('')).toBe('PICTURE');
  });
});

describe('the lives sign for a challenge', () => {
  it('reads BOLLYWOOD on Filmy, with the same locked marks as before', async () => {
    await render(sign(THEMES.filmy, lifeMarks('medium', 0), 7));
    expect(letters().join('')).toBe('BOLLYWOOD');
    expect(screen.getByLabelText(`${ui.livesLeft(7)}, 2 locked`)).toBeTruthy();
  });

  it.each(THEME_ORDER)('shows 9 marks in %s', async (id) => {
    await render(sign(THEMES[id], lifeMarks('hard', 1), 4));
    expect(screen.getAllByTestId('life-mark')).toHaveLength(9);
    expect(screen.getByLabelText(`${ui.livesLeft(4)}, 4 locked`)).toBeTruthy();
  });
});

describe('the Tyohar diyas', () => {
  /** The x of each diya, left to right (each is a group with a translate matrix). */
  async function diyaXs(marks: ReturnType<typeof lifeMarks>) {
    const { toJSON } = await render(
      <Svg>
        <DiyaRow marks={marks} />
      </Svg>,
    );
    return [...JSON.stringify(toJSON()).matchAll(/"matrix":\[1,0,0,1,(\d+),\d+\]/g)].map((m) => Number(m[1]));
  }

  it('shows exactly 7 diyas for 7 lives, with the two end spots empty', async () => {
    expect(await diyaXs(lifeMarks('medium', 2, 7))).toEqual([69, 107, 145, 183, 221, 259, 297]);
  });

  it('shows 9 diyas for a challenge', async () => {
    expect(await diyaXs(lifeMarks('medium', 2))).toHaveLength(9);
    expect(await diyaXs(lifeMarks('easy', 0))).toHaveLength(9);
  });

  it('shows no diya for a missing mark', async () => {
    expect(await diyaXs(['live', 'live', 'used'])).toHaveLength(3);
    expect(await diyaXs([])).toHaveLength(0);
  });
});
