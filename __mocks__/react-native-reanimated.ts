/**
 * Jest's stand-in for react-native-reanimated (#112). Jest picks it up by itself, because it sits next to
 * `node_modules`. The official `react-native-reanimated/mock` doesn't load in this repo (it needs
 * react-native-worklets internals that fail under Jest).
 *
 * `Animated.View` is a plain `View`, so the `entering` prop reaches the rendered element and tests read it
 * there. The animation builders are chainable and only record what was asked: `kind`, `ms` and
 * `reduceMotionV` (the field the real builders use). A shared value keeps what it was last set to, nothing
 * moves over time, and every `set` is listed in `sharedValueSets`.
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

export const useAnimatedStyle = <T,>(style: () => T) => style();
export const useAnimatedProps = <T,>(props: () => T) => props();
export const withTiming = (to: number, config: { duration: number; reduceMotion: ReduceMotion }) => ({ kind: 'timing', to, ...config });
export const withSequence = (...steps: unknown[]) => ({ kind: 'sequence', steps });

export const ZoomIn = builder('ZoomIn');
export const FadeIn = builder('FadeIn');

const Animated = { View, createAnimatedComponent: <T,>(component: T) => component };

export default Animated;
