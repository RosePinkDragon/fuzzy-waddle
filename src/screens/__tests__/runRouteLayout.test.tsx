/**
 * Route layout for the run screens (#168): `play/[theme].tsx` can't share a name with the `play/[theme]/`
 * folder, so Classic lives at `play/[theme]/classic.tsx`. These mount the same file layout (stub screens)
 * and check that the static Adventure route wins over `[theme]`, and that the picker, Classic and the
 * difficulty routes all stay reachable.
 */
import { screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

const layout = {
  'play/adventure': () => <Text>ADVENTURE</Text>,
  'play/[theme]/index': () => <Text>PICKER</Text>,
  'play/[theme]/classic': () => <Text>CLASSIC</Text>,
  'play/[theme]/[difficulty]': () => <Text>DIFFICULTY</Text>,
};

jest.setTimeout(30000);

it.each([
  ['/play/adventure', 'ADVENTURE'],
  ['/play/safar/classic', 'CLASSIC'],
  ['/play/safar', 'PICKER'],
  ['/play/safar/easy', 'DIFFICULTY'],
])('%s shows %s', async (url, text) => {
  await renderRouter(layout, { initialUrl: url });
  expect(screen.getByText(text)).toBeTruthy();
});
