/** #113: the loading state is the hero, a spinner and one line; under reduce motion the spinner is gone. */
import { render, screen } from '@testing-library/react-native';
import { cancelled } from '../../../__mocks__/react-native-reanimated';

import { loading } from '@/copy/strings';
import { MOTION } from '@/themes/motion';
import { THEMES } from '@/themes/themes';

import { LoadingState } from '../LoadingState';

let mockReduced = false;
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduced }));

beforeEach(() => {
  mockReduced = false;
  cancelled.length = 0;
});

const show = () => render(<LoadingState theme={THEMES.safar} label={loading.run} />);
type Drawn = { props: { entering?: { kind: string; ms: number } } };

it('fades in with its line and a spinner, which stops when it goes', async () => {
  const view = await show();
  expect(screen.getByText('Loading your run')).toBeTruthy();
  expect(screen.getByTestId('spinner', { includeHiddenElements: true })).toBeTruthy();
  expect((screen.getByTestId('loading-state') as unknown as Drawn).props.entering).toMatchObject({
    kind: 'FadeIn',
    ms: MOTION.loadingFadeMs,
  });
  expect(cancelled).toHaveLength(0);
  await view.unmount();
  expect(cancelled).toHaveLength(1);
});

it('has no spinner under reduce motion, and keeps the line', async () => {
  mockReduced = true;
  await show();
  expect(screen.queryByTestId('spinner', { includeHiddenElements: true })).toBeNull();
  expect(screen.getByText(loading.run)).toBeTruthy();
});
