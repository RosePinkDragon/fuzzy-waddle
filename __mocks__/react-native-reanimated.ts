/**
 * Jest's stand-in for react-native-reanimated (#112). Jest picks it up by itself, because it sits next to
 * `node_modules`. The official `react-native-reanimated/mock` doesn't load in this repo (it needs
 * react-native-worklets internals that fail under Jest).
 *
 * `Animated.View` is a plain `View`, so the `entering` prop reaches the rendered element and tests read it
 * there. The animation builders are chainable and only record what was asked: `kind`, `ms` and
 * `reduceMotionV` (the field the real builders use).
 */
const { View } = jest.requireActual('react-native');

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

export const ZoomIn = builder('ZoomIn');
export const FadeIn = builder('FadeIn');

const Animated = { View, createAnimatedComponent: <T,>(component: T) => component };

export default Animated;
