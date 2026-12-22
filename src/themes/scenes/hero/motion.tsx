/**
 * How the hero's scenes move (#189), for Filmy now and later themes. A scene has one repeating clock for
 * its stage's loop, and each moving part derives only a transform and an opacity from it, on the UI thread:
 * no path is redrawn and nothing re-renders per frame. At rest every part is exactly its still.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { G } from 'react-native-svg';

import { timing } from '@/components/motion';

type Point = readonly [number, number];

/** A move from a part's still pose. `rotate` (degrees) and `scale` (added to 1) are about `pivot`. */
export interface Offset {
  dx?: number;
  dy?: number;
  rotate?: number;
  scale?: number;
  pivot?: Point;
}

/**
 * One part's loop: the amounts it reaches, and the shape of a cycle. `swing` goes both ways, `breathe` goes
 * out and back, and `ramp` runs out and starts again. All start and end at the still (a ramp by restarting).
 */
export interface Loop extends Offset {
  shape: 'swing' | 'breathe' | 'ramp';
  /** Added to an opacity of 1 at the far end of the shape. */
  opacity?: number;
}

/** How far along its amounts a loop is, at `phase` (0 to 1) of a cycle. */
export function loopAt(shape: Loop['shape'], phase: number): number {
  'worklet';
  if (shape === 'swing') return Math.sin(2 * Math.PI * phase);
  if (shape === 'breathe') return (1 - Math.cos(2 * Math.PI * phase)) / 2;
  return phase;
}

/** The SVG matrix for a move: translate to the pivot, rotate and scale, translate back, then shift. */
export function matrixOf(dx: number, dy: number, rotate: number, scale: number, pivot: Point): number[] {
  'worklet';
  const radians = (rotate * Math.PI) / 180;
  const a = Math.cos(radians) * scale;
  const b = Math.sin(radians) * scale;
  const [x, y] = pivot;
  return [a, b, 0 - b, a, x + dx - a * x + b * y, y + dy - b * x - a * y];
}

const WEB = Platform.OS === 'web';

/**
 * The props that move an SVG group. The web shape reads a `transform` string; the native group takes only a
 * `matrix`, which Reanimated passes straight to it.
 */
export function groupProps(matrix: number[], opacity: number): { opacity: number; transform?: string; matrix?: number[] } {
  'worklet';
  return WEB ? { transform: `matrix(${matrix.join(' ')})`, opacity } : { matrix, opacity };
}

export const AnimatedG = Animated.createAnimatedComponent(G);

interface MovingProps {
  /** The part's loop, driven by the scene's `clock`. */
  loop?: Loop;
  clock: SharedValue<number>;
  /** Where the part is when its stage is wholly gone: it travels from or to there as `presence` changes. */
  away?: Offset;
  /** 1 when the part's stage is fully shown, 0 when it is gone. */
  presence?: SharedValue<number>;
  /** Also fade with `presence`. */
  fade?: boolean;
  testID?: string;
  children: ReactNode;
}

/** A group that moves with its loop and its stage change. */
export function Moving({ loop, clock, away, presence, fade, testID, children }: MovingProps) {
  const animatedProps = useAnimatedProps(() => {
    const here = presence ? presence.get() : 1;
    const gone = 1 - here;
    const s = loop ? loopAt(loop.shape, clock.get()) : 0;
    const matrix = matrixOf(
      (away?.dx ?? 0) * gone + (loop?.dx ?? 0) * s,
      (away?.dy ?? 0) * gone + (loop?.dy ?? 0) * s,
      (away?.rotate ?? 0) * gone + (loop?.rotate ?? 0) * s,
      1 + (loop?.scale ?? 0) * s,
      away?.pivot ?? loop?.pivot ?? [0, 0],
    );
    return groupProps(matrix, (fade ? here : 1) * (1 + (loop?.opacity ?? 0) * s));
  });

  return (
    <AnimatedG animatedProps={animatedProps} testID={testID}>
      {children}
    </AnimatedG>
  );
}

/**
 * The scene's one repeating clock, 0 to 1 each `periodMs`. It restarts at rest when `stage` changes, after
 * waiting `delayMs` for the change to play, and stays at rest while `running` is false.
 */
export function useStageLoop(stage: string, periodMs: number, running: boolean, delayMs: number): SharedValue<number> {
  const clock = useSharedValue(0);
  useEffect(() => {
    clock.set(0);
    if (!running) return;
    const cycle = withTiming(1, { ...timing(periodMs), easing: Easing.linear });
    const loop = withRepeat(cycle, -1, false, undefined, ReduceMotion.Never);
    clock.set(delayMs > 0 ? withDelay(delayMs, loop, ReduceMotion.Never) : loop);
    return () => cancelAnimation(clock);
  }, [stage, periodMs, running, delayMs, clock]);
  return clock;
}

export interface StageChange<S> {
  shown: S;
  /** The stage still on its way out, or null when `shown` is drawn alone, as it is after any snap. */
  from: S | null;
  /** How long the change to `shown` takes: 0 after a snap. It stays set once the change has ended. */
  ms: number;
}

/** Follows the stage on screen. With `animate`, the stage it left stays on for `msFor` the change. */
export function useStageChange<S>(shown: S, animate: boolean, msFor: (from: S, to: S) => number): StageChange<S> {
  const [change, setChange] = useState<StageChange<S>>({ shown, from: null, ms: 0 });
  if (change.shown !== shown) {
    setChange(animate ? { shown, from: change.shown, ms: msFor(change.shown, shown) } : { shown, from: null, ms: 0 });
  }

  useEffect(() => {
    if (change.from === null) return;
    const done = setTimeout(() => setChange((c) => ({ ...c, from: null })), change.ms);
    return () => clearTimeout(done);
  }, [change]);

  return change;
}
