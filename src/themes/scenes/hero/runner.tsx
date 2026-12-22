/**
 * A part that crosses the scene, leaves it, and comes back after a gap that is picked afresh each time (#214,
 * Safar's train). Every pass is one linear animation, and the callback at its end picks the next gap and starts
 * the next pass on the UI thread, so React renders nothing for it.
 *
 * The gap is spent off screen, still travelling: react-native-svg can drop a `matrix` once an animation has
 * settled (see `motion.tsx`), so the part must not settle where it can't be seen.
 */
import { useEffect, type ReactNode } from 'react';
import {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { AnimatedG, groupProps, matrixOf } from './motion';

/** Sideways positions are shifts from the part's still, in art units. */
export interface Run {
  /** The shift at which the part is just out of sight on the side it comes in from. */
  enters: number;
  /** The shift at which it is just out of sight on the far side. More than `enters`. */
  leaves: number;
  /** How long it takes from `enters` to `leaves`. Every pass goes at this speed. */
  runMs: number;
  /** The shortest and longest wait out of sight before it comes back. */
  gapMs: readonly [number, number];
}

/** Carries the part from `from` until it has left, then sends the next pass. */
function pass(at: SharedValue<number>, run: Run, from: number) {
  'worklet';
  const perMs = (run.leaves - run.enters) / run.runMs;
  at.set(from);
  at.set(
    withTiming(
      run.leaves,
      { duration: (run.leaves - from) / perMs, easing: Easing.linear, reduceMotion: ReduceMotion.Never },
      (finished) => {
        'worklet';
        // Not finished means cancelled: nothing may start it again.
        if (!finished) return;
        const [shortest, longest] = run.gapMs;
        const gap = shortest + Math.random() * (longest - shortest);
        pass(at, run, run.enters - gap * perMs);
      },
    ),
  );
}

/**
 * The part's shift. While `running`, it sets off from its still, leaves, and keeps coming back. Otherwise, and
 * once the scene is gone, it is cancelled and parked at its still.
 */
export function useRunner(run: Run, running: boolean): SharedValue<number> {
  const at = useSharedValue(0);

  useEffect(() => {
    if (!running) return;
    pass(at, run, 0);
    return () => {
      cancelAnimation(at);
      at.set(0);
    };
  }, [at, run, running]);

  return at;
}

/** A group carried sideways by a runner. */
export function Carried({ at, testID, children }: { at: SharedValue<number>; testID?: string; children: ReactNode }) {
  const animatedProps = useAnimatedProps(() => groupProps(matrixOf(at.get(), 0, 0, 1, [0, 0]), 1));
  return (
    <AnimatedG animatedProps={animatedProps} testID={testID}>
      {children}
    </AnimatedG>
  );
}
