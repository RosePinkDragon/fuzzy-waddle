/**
 * Jest's stand-in for react-native-reanimated (#112). Jest picks it up by itself, because it sits next to
 * `node_modules`. The official `react-native-reanimated/mock` doesn't load in this repo (it needs
 * react-native-worklets internals that fail under Jest).
 *
 * `Animated.View` is a plain `View`, so the `entering` prop reaches the rendered element and tests read it
 * there. The animation builders are chainable and only record what was asked: `kind`, `ms` and
 * `reduceMotionV` (the field the real builders use). A shared value keeps what it was last set to, nothing
 * moves over time, and every `set` is listed in `sharedValueSets`. Each `useAnimatedProps` result is listed in
 * `animatedPropsResults`, its worklet in `animatedPropsUpdaters` and each cancelled shared value in
 * `cancelled` (#189), and each derived value's worklet in `derivedUpdaters` (#224).
 */
const { View } = jest.requireActual('react-native');
const { useState } = jest.requireActual('react');

export enum ReduceMotion {
  System = 'system',
  Always = 'always',
  Never = 'never',
}

export class RecordedAnimation {
  ms: number | undefined;
  reduceMotionV: ReduceMotion = ReduceMotion.System;
  constructor(readonly kind: string) {}
  duration(ms: number) {
    this.ms = ms;
    return this;
  }
  delay() {
    return this;
  }
  reduceMotion(value: ReduceMotion) {
    this.reduceMotionV = value;
    return this;
  }
}

/** Like the real builders, `Kind.duration(ms)` starts a new object. */
function builder(kind: string) {
  return {
    duration: (ms: number) => new RecordedAnimation(kind).duration(ms),
    delay: () => new RecordedAnimation(kind),
    reduceMotion: (value: ReduceMotion) => new RecordedAnimation(kind).reduceMotion(value),
  };
}

/** Every value set on a shared value, oldest first. Tests clear it between renders. */
export const sharedValueSets: unknown[] = [];

export function useSharedValue<T>(initial: T) {
  const [shared] = useState(() => {
    let value = initial;
    return {
      get: () => value,
      set: (next: T) => {
        value = next;
        sharedValueSets.push(next);
      },
    };
  });
  return shared;
}

/** The worklets behind derived values. A derived value is worked out each time it is read. */
export const derivedUpdaters: unknown[] = [];

export function useDerivedValue<T>(updater: () => T) {
  derivedUpdaters.push(updater);
  return { get: updater };
}

export const useAnimatedStyle = <T,>(style: () => T) => style();
/** What each `useAnimatedProps` worked out, at render time. */
export const animatedPropsResults: unknown[] = [];

/** The worklets behind them: `__closure` holds what each one subscribes to. */
export const animatedPropsUpdaters: unknown[] = [];

export function useAnimatedProps<T>(props: () => T) {
  animatedPropsUpdaters.push(props);
  const result = props();
  animatedPropsResults.push(result);
  return result;
}

/** Every shared value whose animation was cancelled. */
export const cancelled: unknown[] = [];
export const cancelAnimation = (shared: unknown) => {
  cancelled.push(shared);
};

export const Easing = { linear: (t: number) => t };
export const withDelay = (ms: number, animation: unknown, reduceMotion: ReduceMotion) => ({ kind: 'delay', ms, animation, reduceMotion });
export const withRepeat = (animation: unknown, reps: number, reverse: boolean, _callback: unknown, reduceMotion: ReduceMotion) => ({
  kind: 'repeat',
  animation,
  reps,
  reverse,
  reduceMotion,
});
/** A timing that was given an end callback keeps it, so a test can finish (`true`) or cancel (`false`) it (#214). */
export const withTiming = (
  to: number,
  config: { duration: number; reduceMotion: ReduceMotion },
  callback?: (finished?: boolean) => void,
) => ({ kind: 'timing', to, ...config, ...(callback && { callback }) });
export const withSequence = (...steps: unknown[]) => ({ kind: 'sequence', steps });

export const ZoomIn = builder('ZoomIn');
export const FadeIn = builder('FadeIn');

const Animated = { View, createAnimatedComponent: <T,>(component: T) => component };

export default Animated;
