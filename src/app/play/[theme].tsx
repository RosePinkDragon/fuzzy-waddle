/**
 * Classic for one category (`run:<theme>:classic`) at `/play/<theme>`. There is no difficulty step and no
 * nested route: `/play/<theme>/easy`, `/play/<theme>/classic` and any other deeper path match nothing here
 * and take `+not-found` home, so an old link never opens a slot. A static `play/adventure.tsx` wins over this.
 */
import { Redirect, useLocalSearchParams } from 'expo-router';

import { RunScreen } from '@/screens/RunScreen';
import { isThemeId } from '@/themes/themes';

export default function ClassicRoute() {
  const { theme } = useLocalSearchParams<{ theme: string }>();
  if (!isThemeId(theme)) return <Redirect href="/" />;
  return <RunScreen key={`${theme}:classic`} scope={theme} mode="classic" />;
}
