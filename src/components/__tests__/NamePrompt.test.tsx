import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { namePrompt } from '@/copy/strings';
import { THEME_ORDER, THEMES } from '@/themes/themes';

import { NamePrompt } from '../NamePrompt';
import { ThemeProvider } from '../ThemeContext';

jest.setTimeout(30000);

describe('the name box buttons', () => {
  it.each(THEME_ORDER)('are at least 44px tall in %s', async (id) => {
    await render(
      <ThemeProvider value={THEMES[id]}>
        <NamePrompt visible initial="" onSubmit={() => {}} onCancel={() => {}} />
      </ThemeProvider>,
    );
    for (const name of [namePrompt.cancel, namePrompt.share]) {
      const button = screen.getByRole('button', { name });
      expect(StyleSheet.flatten(button.props.style).height).toBeGreaterThanOrEqual(44);
    }
  });
});
