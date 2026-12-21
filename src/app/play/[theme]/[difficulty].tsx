/** A difficulty run (`run:<theme>:<difficulty>`). Stays until #169 removes the picker that links here. */
import { Redirect, useLocalSearchParams } from 'expo-router';

import { DIFFICULTY_ORDER } from '@/game/config';
import type { Difficulty } from '@/game/types';
import { RunScreen } from '@/screens/RunScreen';
import { isThemeId } from '@/themes/themes';

export default function RunRoute() {
  const params = useLocalSearchParams<{ theme: string; difficulty: string }>();
  if (!isThemeId(params.theme) || !DIFFICULTY_ORDER.includes(params.difficulty as Difficulty)) {
    return <Redirect href="/" />;
  }
  return <RunScreen key={`${params.theme}:${params.difficulty}`} scope={params.theme} mode={params.difficulty as Difficulty} />;
}
