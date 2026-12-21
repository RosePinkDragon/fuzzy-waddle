import { render, screen } from '@testing-library/react-native';

import { BrandMark } from '../BrandMark';
import { Header } from '../Header';
import { ShareCard } from '../ShareCard';
import { ThemeProvider } from '../ThemeContext';
import { THEMES } from '@/themes/themes';

// The mark is hidden from screen readers on purpose, so queries must include hidden elements.
const HIDDEN = { includeHiddenElements: true };
const wrap = (ui: React.ReactElement) => <ThemeProvider value={THEMES.filmy}>{ui}</ThemeProvider>;

describe('BrandMark', () => {
  it('renders at the default size with a rounded-square radius', async () => {
    await render(<BrandMark />);
    const style = screen.getByTestId('brand-mark', HIDDEN).props.style;
    expect(style).toMatchObject({ width: 56, height: 56, borderRadius: 12 });
  });

  it('follows the size prop', async () => {
    await render(<BrandMark size={100} />);
    expect(screen.getByTestId('brand-mark', HIDDEN).props.style).toMatchObject({ width: 100, height: 100, borderRadius: 22 });
  });

  it('is hidden from screen readers', async () => {
    await render(<BrandMark />);
    const mark = screen.getByTestId('brand-mark', HIDDEN);
    expect(mark.props.accessible).toBe(false);
    expect(mark.props.accessibilityElementsHidden).toBe(true);
    expect(mark.props.importantForAccessibility).toBe('no-hide-descendants');
  });
});

describe('where the mark appears', () => {
  it('Header shows it only when asked and no club badge is shown', async () => {
    const { rerender } = await render(wrap(<Header label="L" title="T" />));
    expect(screen.queryByTestId('brand-mark', HIDDEN)).toBeNull();
    await rerender(wrap(<Header label="L" title="T" mark />));
    expect(screen.getByTestId('brand-mark', HIDDEN).props.style).toMatchObject({ width: 36 });
    await rerender(wrap(<Header label="L" title="T" club="50 Cr Club" mark />));
    expect(screen.queryByTestId('brand-mark', HIDDEN)).toBeNull();
  });

  it('ShareCard shows a small mark before the footer text', async () => {
    await render(wrap(<ShareCard line="line" footer="foot" />));
    expect(screen.getByTestId('brand-mark', HIDDEN).props.style).toMatchObject({ width: 18 });
    expect(screen.getByText(/Desi Hangman · foot/)).toBeTruthy();
  });
});
