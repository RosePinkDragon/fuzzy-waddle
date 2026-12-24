/**
 * What a slow load shows over its theme's background (#113, design/source/LoadingStates.dc.html): the hero,
 * a spinner and one line. Under reduce motion there is no spinner.
 */
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { MOTION } from '@/themes/motion';
import { HERO_STANDING, HERO_STANDING_VIEWBOX, HeroFigure } from '@/themes/scenes/hero';
import type { Theme } from '@/themes/types';

import { loadingEntering, timing } from './motion';
import { Txt } from './Txt';

function Spinner({ color }: { color: string }) {
  const turn = useSharedValue(0);
  useEffect(() => {
    const round = withTiming(360, { ...timing(MOTION.spinnerLoopMs), easing: Easing.linear });
    turn.set(withRepeat(round, -1, false, undefined, ReduceMotion.Never));
    return () => cancelAnimation(turn);
  }, [turn]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));
  return (
    <Animated.View style={style} testID="spinner">
      <Svg width={26} height={26} viewBox="0 0 26 26">
        <Circle cx={13} cy={13} r={10} fill="none" stroke={color} strokeOpacity={0.25} strokeWidth={3} />
        <Path d="M13 3 a10 10 0 0 1 10 10" fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" />
      </Svg>
    </Animated.View>
  );
}

export function LoadingState({ theme, label }: { theme: Theme; label: string }) {
  const reduced = useReduceMotion();
  return (
    <Animated.View entering={loadingEntering()} style={styles.box} testID="loading-state">
      {/* The picture says nothing the line doesn't. */}
      <View style={styles.art} aria-hidden>
        <Svg width={42} height={70} viewBox={HERO_STANDING_VIEWBOX}>
          <HeroFigure {...HERO_STANDING} />
        </Svg>
        {reduced ? null : <Spinner color={theme.colors.accent} />}
      </View>
      <Txt size={13} weight={700} color={theme.colors.text} align="center" role="status">
        {label}
      </Txt>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  art: { alignItems: 'center', gap: 8 },
});
