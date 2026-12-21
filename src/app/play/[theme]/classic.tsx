/**
 * Classic for one category (`run:<theme>:classic`) at `/play/<theme>/classic`. It sits beside the picker
 * because `[theme].tsx` can't share a name with the `[theme]/` folder; #169 removes the picker and moves it.
 */
import { Redirect, useLocalSearchParams } from 'expo-router';

import { RunScreen } from '@/screens/RunScreen';
import { isThemeId } from '@/themes/themes';

export default function ClassicRoute() {
  const { theme } = useLocalSearchParams<{ theme: string }>();
  if (!isThemeId(theme)) return <Redirect href="/" />;
  return <RunScreen key={`${theme}:classic`} scope={theme} mode="classic" />;
}
