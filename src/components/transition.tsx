/**
 * Screen transitions (#257). Every screen is drawn as two layers: its background, which holds still and changes
 * in one frame, and its content, which fades and slides. The JS stack keeps both screens of a move mounted and
 * gives their progress; `transitionStackOptions` turns its own animation off.
 *
 * Route-agnostic: a screen knows only whether it is the card on top, whether it is the focused one, and whether
 * the screen it comes from has the same background colour.
 *
 * Views that change inside one route move the same way with `ViewTransition` (#258).
 */
import { useIsFocused, useRoute } from 'expo-router';
import { CardAnimationContext, type StackCardInterpolationProps, type StackNavigationOptions } from 'expo-router/js-stack';
import {
  createContext,
  memo,
  use,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { Animated, Easing, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import {
  backgroundCurve,
  closeEasing,
  contentCurve,
  INERT_ABOVE,
  moveMs,
  moveStore,
  transitionFor,
  transitionMs,
  type Side,
} from '@/lib/transition';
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

/** One move between two views inside a route: see `ViewTransition`. */
interface ViewMove {
  /** 0 to 1, linear over `ms`. */
  progress: Animated.Value;
  /** The old content may still be showing while the new one comes in: both share one background. */
  sameColor: boolean;
  timing: ScreenTransition;
  ms: number;
}

/** Undefined outside a `ViewTransition`; inside one, the latest move (none before the first). */
const ViewMoveContext = createContext<{ move: ViewMove | null; moving: boolean } | undefined>(undefined);
const ViewLeavingContext = createContext(false);

/** True in a view that is on its way out: it must not act on anything. */
export const useViewLeaving = (): boolean => use(ViewLeavingContext);

/** How far a move has put a screen's layers from rest. */
interface Motion {
  opacity: Animated.AnimatedNode;
  translateX: Animated.AnimatedNode;
  background: Animated.AnimatedNode | number;
}

function motionOf(progress: Pick<Animated.AnimatedInterpolation<number>, 'interpolate'>, side: Side): Motion {
  const curve = contentCurve(side);
  const slide = (side.top ? 1 : -1) * side.timing.slidePx;
  return {
    opacity: progress.interpolate({ ...curve, extrapolate: 'clamp' }),
    translateX: progress.interpolate({
      inputRange: curve.inputRange,
      outputRange: curve.outputRange.map((o) => (1 - o) * slide),
      extrapolate: 'clamp',
    }),
    background: side.top ? progress.interpolate({ ...backgroundCurve(side), extrapolate: 'clamp' }) : 1,
  };
}

/** A screen's background and content, moved apart by the stack or by a `ViewTransition`; else drawn at rest. */
export function TransitionLayers(props: LayersProps) {
  const card = use(CardAnimationContext);
  return card ? <CardLayers card={card} {...props} /> : <Layers {...props} />;
}

function CardLayers({ card, ...props }: LayersProps & { card: StackCardInterpolationProps }) {
  const { color, known = true, transition } = props;
  const { key } = useRoute();
  const focused = useIsFocused();
  const leaving = useViewLeaving();
  const reduced = useReduceMotion();
  const move = useSyncExternalStore(moveStore.subscribe, moveStore.get, moveStore.get);

  // Before the first frame of the move, so both screens already know what they share. A view on its way out
  // no longer speaks for its route.
  useLayoutEffect(() => {
    if (focused && !leaving) moveStore.arrive(key, known ? color : null, transition);
  }, [focused, leaving, key, known, color, transition]);

  // The card under another one follows that one's progress.
  const top = card.next === undefined;
  const progress = card.next?.progress ?? card.current.progress;

  const motion = useMemo(() => {
    const timing = transitionFor(move.transition, reduced);
    return motionOf(progress, { top, arriving: focused, sameColor: move.sameColor, timing, ms: cardMs(reduced), closeSpan: closeSpan() });
  }, [progress, top, focused, move.sameColor, move.transition, reduced]);

  // The screen being left takes no taps; on web `public/index.html` carries that to the card around it.
  return <Layers {...props} motion={motion} focused={focused} moving={move.moving} />;
}

const both = (
  combine: typeof Animated.add,
  a: Animated.AnimatedNode | number | undefined,
  b: Animated.AnimatedNode | number | undefined,
  rest: number,
) => (a !== undefined && b !== undefined ? combine(a as Animated.Value, b as Animated.Value) : (a ?? b ?? rest));

interface MovingProps {
  /** The stack's part, when the screen is a card. */
  motion?: Motion;
  focused?: boolean;
  moving?: boolean;
}

/** The two layers. A view's move comes on top of its card's, so both can run at once. */
function Layers({ color, testID, contentStyle, children, motion, focused, moving }: LayersProps & MovingProps) {
  const view = use(ViewMoveContext);
  const leaving = useViewLeaving();
  const move = view?.move;
  // The leaving view is under the arriving one, and both read the same progress forwards.
  const own = useMemo(
    () => move && motionOf(move.progress, { ...move, top: !leaving, arriving: !leaving, closeSpan: 1 }),
    [move, leaving],
  );

  if (!motion && !view) {
    return (
      <View style={[styles.fill, { backgroundColor: color }]} testID={testID}>
        <View style={[styles.fill, contentStyle]}>{children}</View>
      </View>
    );
  }

  const opacity = both(Animated.multiply, motion?.opacity, own?.opacity, 1);
  const translateX = both(Animated.add, motion?.translateX, own?.translateX, 0);
  const background = both(Animated.multiply, motion?.background, own?.background, 1);
  return (
    <View style={[styles.fill, focused !== undefined && { pointerEvents: focused ? 'auto' : 'none' }]} testID={testID}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: color, opacity: background as Animated.Value }]} />
      <Animated.View
        // Android: fade the content as one picture, so layers don't show through each other; only while moving.
        renderToHardwareTextureAndroid={!!moving || !!view?.moving}
        style={[styles.fill, contentStyle, { opacity: opacity as Animated.Value, transform: [{ translateX: translateX as Animated.Value }] }]}
      >
        {children}
      </Animated.View>
    </View>
  );
}

/** Holds what it last drew once `held`: a view being left is never drawn with the next one's content. */
const Held = memo(
  function Held({ children }: { children: ReactNode; held: boolean }) {
    return children;
  },
  (_, next) => next.held,
);

/** On web a view being left also gives up the keyboard focus, so Enter can't press its buttons again. */
const makeInert = (node: unknown) => {
  if (Platform.OS === 'web' && node) (node as HTMLElement).inert = true;
};

interface ViewTransitionProps {
  /** Which view `children` is; a new name is a move. Null is a bare placeholder: nothing moves from or to it. */
  view: string | null;
  /** The view's background colour. */
  color: string;
  /** The view's theme's own transition. */
  transition?: ScreenTransition;
  /**
   * The old content is gone before the new one comes in, as between two colours. For a result view whose
   * picture is the one the old view ended on, which would otherwise show twice, a little apart.
   */
  apart?: boolean;
  children: ReactNode;
}

/**
 * The default transition between views that change inside one route (#258). The view being left stays mounted
 * under the new one until that is in place: as it last was, deaf to taps and hidden from screen readers.
 *
 * One inside another has no say until it has a move of its own, so the outer move reaches the screens in it (#113).
 */
export function ViewTransition({ view, color, transition, apart = false, children }: ViewTransitionProps) {
  const reduced = useReduceMotion();
  const outer = use(ViewMoveContext);
  const [shown, setShown] = useState({ view, color, id: 0, move: null as ViewMove | null, from: null as number | null });

  // During render, so no frame shows the new view in place.
  if (shown.view !== view) {
    const moves = shown.view !== null && view !== null;
    const timing = transitionFor(transition, reduced);
    setShown({
      view,
      color,
      id: shown.id + 1,
      move: moves
        ? { progress: new Animated.Value(0), sameColor: !apart && shown.color === color, timing, ms: transitionMs(timing) }
        : null,
      from: moves ? shown.id : null,
    });
  } else if (shown.color !== color) {
    setShown({ ...shown, color });
  }

  const { move, from, id } = shown;
  useEffect(() => {
    if (!move) return;
    const run = Animated.timing(move.progress, {
      toValue: 1,
      duration: move.ms,
      easing: Easing.linear,
      useNativeDriver: Platform.OS !== 'web',
    });
    run.start(({ finished }) => {
      if (finished) setShown((s) => (s.move === move ? { ...s, from: null } : s));
    });
    return () => run.stop();
  }, [move]);

  // A bare placeholder has nothing to move.
  const bare = shown.view === null;
  const value = useMemo(() => {
    if (outer && !move) return outer;
    return bare ? undefined : { move, moving: from !== null };
  }, [outer, bare, move, from]);

  return (
    <ViewMoveContext value={value}>
      <View style={styles.fill}>
        {(from === null ? [id] : [from, id]).map((layer) => {
          const leaving = layer !== id;
          return (
            <View
              key={layer}
              ref={leaving ? makeInert : undefined}
              style={[StyleSheet.absoluteFill, { pointerEvents: leaving ? 'none' : 'auto' }]}
              aria-hidden={leaving}
              testID={leaving ? 'view-leaving' : 'view-current'}
            >
              <ViewLeavingContext value={leaving}>
                <Held held={leaving}>{leaving ? null : children}</Held>
              </ViewLeavingContext>
            </View>
          );
        })}
      </View>
    </ViewMoveContext>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
