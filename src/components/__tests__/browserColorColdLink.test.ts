/**
 * #113: `public/index.html` starts a play link's page in the link's own colour, so `BrowserColor` must not
 * think the page is Filmy, or a placeholder letting go would paint it Filmy for a moment.
 */
import { renderHook } from '@testing-library/react-native';

import { THEMES } from '@/themes/themes';

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => () => void) => jest.requireActual('react').useEffect(effect, [effect]),
}));

const safar = THEMES.safar.colors.bg;
const page = { documentElement: { style: { backgroundColor: safar } }, body: { style: { backgroundColor: safar } } };

beforeAll(() => {
  Object.defineProperty(globalThis, 'location', { value: { pathname: '/play/safar' }, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'document', { value: { ...page, querySelectorAll: () => [] }, configurable: true, writable: true });
});

it('leaves a play link in its own colour while one view hands over to the next', async () => {
  // Loaded here, once the page is there: it reads the address as it loads.
  const { BrowserColor } = jest.requireActual<typeof import('../BrowserColor.web')>('../BrowserColor.web');
  const view = await renderHook(() => BrowserColor({ color: safar }));
  await view.unmount();
  expect(page.body.style.backgroundColor).toBe(safar);
});
