/** The current home (until #170): a category card opens the Classic run at `/play/<theme>`, nothing nested. */
import { fireEvent, render, screen } from '@testing-library/react-native';

import Home from '@/app/index';
import { THEME_ORDER } from '@/themes/themes';

const mockRouter = { push: jest.fn(), replace: jest.fn() };
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    useRouter: () => mockRouter,
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});
jest.mock('@/lib/runController', () => ({ bestForTheme: jest.fn(() => Promise.resolve(null)) }));
jest.setTimeout(30000);

it.each(THEME_ORDER)('the %s card pushes /play/%s', async (id) => {
  jest.clearAllMocks();
  await render(<Home />);
  await fireEvent.press(screen.getByTestId(`category-${id}`));
  expect(mockRouter.push).toHaveBeenCalledTimes(1);
  expect(mockRouter.push).toHaveBeenCalledWith(`/play/${id}`);
});
