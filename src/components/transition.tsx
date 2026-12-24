/**
 * Screen transitions (#257). Every screen is drawn as two layers: its background, which holds still and changes
 * in one frame, and its content, which fades and slides. The JS stack keeps both screens of a move mounted and
 * gives their progress; `transitionStackOptions` turns its own animation off.
 *
 * Route-agnostic: a screen knows only whether it is the card on top, whether it is the focused one, and whether
 * the screen it comes from has the same background colour.
 */
import { useIsFocused, useRoute } from 'expo-router';
import { CardAnimationContext, type StackCardInterpolationProps, type StackNavigationOptions } from 'expo-router/js-stack';
import { use, useLayoutEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { Animated, Easing, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { backgroundCurve, closeEasing, contentCurve, INERT_ABOVE, moveMs, moveStore, transitionFor } from '@/lib/transition';
import type { ScreenTransition } from '@/themes/motion';
import { THEMES } from '@/themes/themes';

/** How long every card's animation runs. */
export const cardMs = (reduced: boolean): number => moveMs(reduced, Object.values(THEMES).map((t) => t.transition));

/**
 * A close jumps to where the card under takes taps. Not on iOS: its swipe back changes focus only after the
 * close has started, so the jump would flash, and the uncovered screen stays untappable until the move ends.
 */
const closeSpan = (): number => (Platform.OS === 'ios' ? 1 : INERT_ABOVE);

/** The stack's options: an even progress over the move, and no look of its own. The screens draw the move. */
export function transitionStackOptions(reduced: boolean): StackNavigationOptions {
  const spec = (easing: (x: number) => number) => ({ animation: 'timing' as const, config: { duration: cardMs(reduced), easing } });
  return {
    headerShown: false,
    // `float` keeps the card a plain full-height box on web.
    headerMode: 'float',
    // Named, because web's default is no animation at all.
    animation: 'default',
    transitionSpec: { open: spec(Easing.linear), close: spec(closeEasing(closeSpan())) },
    cardStyleInterpolator: () => ({}),
    cardStyle: { backgroundColor: 'transparent' },
    cardOverlayEnabled: false,
    cardShadowEnabled: false,
  };
}

interface LayersProps {
  /** The screen's background colour. */
  color: string;
  /** False while `color` is a stand-in for a theme not known yet, so it is never taken to match. */
  known?: boolean;
  /** The screen's theme's own transition. */
  transition?: ScreenTransition;
  testID?: string;
  contentStyle?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

/** A screen's background and content, moved apart by the stack. Outside a stack they are drawn at rest. */
export function TransitionLayers(props: LayersProps) {
  const card = use(CardAnimationContext);
  if (card) return <MovingLayers card={card} {...props} />;
  const { color, testID, contentStyle, children } = props;
  return (
    <View style={[styles.fill, { backgroundColor: color }]} testID={testID}>
      <View style={[styles.fill, contentStyle]}>{children}</View>
    </View>
  );
}

function MovingLayers({ card, color, known = true, transition, testID, contentStyle, children }: LayersProps & { card: StackCardInterpolationProps }) {
  const { key } = useRoute();
  const focused = useIsFocused();
  const reduced = useReduceMotion();
  const move = useSyncExternalStore(moveStore.subscribe, moveStore.get, moveStore.get);

  // Before the first frame of the move, so both screens already know what they share.
  useLayoutEffect(() => {
    if (focused) moveStore.arrive(key, known ? color : null, transition);
  }, [focused, key, known, color, transition]);

  // The card under another one follows that one's progress.
  const top = card.next === undefined;
  const progress = card.next?.progress ?? card.current.progress;

  const { opacity, translateX, background } = useMemo(() => {
    const timing = transitionFor(move.transition, reduced);
    const side = { top, arriving: focused, sameColor: move.sameColor, timing, ms: cardMs(reduced), closeSpan: closeSpan() };
    const curve = contentCurve(side);
    const slide = (top ? 1 : -1) * timing.slidePx;
    return {
      opacity: progress.interpolate({ ...curve, extrapolate: 'clamp' }),
      translateX: progress.interpolate({
        inputRange: curve.inputRange,
        outputRange: curve.outputRange.map((o) => (1 - o) * slide),
        extrapolate: 'clamp',
      }),
      background: top ? progress.interpolate({ ...backgroundCurve(side), extrapolate: 'clamp' }) : 1,
    };
  }, [progress, top, focused, move.sameColor, move.transition, reduced]);

  return (
    // The screen being left takes no taps; on web `public/index.html` carries that to the card around it.
    <View style={[styles.fill, { pointerEvents: focused ? 'auto' : 'none' }]} testID={testID}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: color, opacity: background }]} />
      <Animated.View
        // Android: fade the content as one picture, so layers don't show through each other; only while moving.
        renderToHardwareTextureAndroid={move.moving}
        style={[styles.fill, contentStyle, { opacity, transform: [{ translateX }] }]}
      >
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
