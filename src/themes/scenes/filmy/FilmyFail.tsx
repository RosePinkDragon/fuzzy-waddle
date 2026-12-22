/**
 * Filmy's fail beat (#189): the frames of design/source/FilmyFailBeat on one clock. He slips, falls and
 * splashes, the crocodile grins, and his scarf floats. It ends inside `failBeatMs`, before the flop screen.
 * A run that was already lost shows the last frame still.
 */
import { useEffect, type ComponentType, type ReactNode } from 'react';
import {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { timing } from '@/components/motion';
import { FAIL_BEAT, MOTION } from '@/themes/motion';

import { AnimatedG, groupProps, INHERITED, matrixOf } from '../hero/motion';
import type { MoveProps } from '../move';
import * as P from '../ported';
import { SkyMove } from './FilmySky';

type Frame = (typeof FAIL_BEAT)[number]['frame'];
type Slot = 'crocodile' | 'effects' | 'hero';

const ART: Record<Frame, Partial<Record<Slot, ComponentType<MoveProps>>>> = {
  // The slip and the fall keep the last life's reared crocodile.
  slip: { crocodile: P.FilmyLastLifeCrocodileScene, effects: P.FilmyFailSlipEffectsScene, hero: P.FilmyFailSlipHeroScene },
  fall: { crocodile: P.FilmyLastLifeCrocodileScene, effects: P.FilmyFailFallEffectsScene, hero: P.FilmyFailFallHeroScene },
  splash: { crocodile: P.FilmyFailSplashCrocodileScene, effects: P.FilmyFailSplashEffectsScene },
  gulp: { crocodile: P.FilmyFailGulpCrocodileScene, effects: P.FilmyFailGulpEffectsScene },
  gone: { crocodile: P.FilmyFailGoneCrocodileScene, effects: P.FilmyFailGoneEffectsScene },
};

/** How far down each falling frame's hero travels, from its start to its end. */
const DRIFT: Partial<Record<Frame, readonly [number, number]>> = { slip: [-6, 0], fall: [-12, 30] };

/** When each frame starts and ends, on a clock of 0 to 1. The last one stays. */
export const FAIL_FRAMES = FAIL_BEAT.map(({ frame, share }, i) => {
  const from = FAIL_BEAT.slice(0, i).reduce((sum, f) => sum + f.share, 0);
  return { frame, from, to: i === FAIL_BEAT.length - 1 ? 2 : from + share };
});

/**
 * A frame's opacity and drop at time `t`. Under reduce motion (`fade`) there is no timeline: the clock
 * crossfades the first frame out and the last one in.
 */
export function frameAt(t: number, from: number, to: number, drift: readonly [number, number] | undefined, fade?: 'out' | 'in') {
  'worklet';
  if (fade) return { opacity: fade === 'out' ? 1 - t : t, dy: 0 };
  const u = Math.min(1, Math.max(0, (t - from) / (to - from)));
  // Eased in: a fall speeds up.
  return { opacity: t >= from && t < to ? 1 : 0, dy: drift ? drift[0] + (drift[1] - drift[0]) * u * u : 0 };
}

interface ShownProps {
  clock: SharedValue<number>;
  from: number;
  to: number;
  drift?: readonly [number, number];
  fade?: 'out' | 'in';
  testID: string;
  children: ReactNode;
}

function Shown({ clock, from, to, drift, fade, testID, children }: ShownProps) {
  const animatedProps = useAnimatedProps(() => {
    const { opacity, dy } = frameAt(clock.get(), from, to, drift, fade);
    // Hidden through its paint, never the group: most frames are hidden at any moment, and Android draws each
    // part-opaque group through a bitmap the size of the scene.
    return groupProps(matrixOf(0, dy, 0, 1, [0, 0]), 1, opacity);
  });
  return (
    <AnimatedG {...INHERITED} animatedProps={animatedProps} testID={testID}>
      {children}
    </AnimatedG>
  );
}

export function FilmyFail({ animate, reduced }: { animate: boolean; reduced: boolean }) {
  const clock = useSharedValue(animate ? 0 : 1);
  useEffect(() => {
    if (!animate) return;
    clock.set(0);
    clock.set(
      reduced
        ? withDelay(MOTION.failHoldReducedMs, withTiming(1, timing(MOTION.reducedFadeMs)), ReduceMotion.Never)
        : withTiming(1, { ...timing(MOTION.failBeatMs), easing: Easing.linear }),
    );
    return () => cancelAnimation(clock);
  }, [animate, reduced, clock]);

  const last = FAIL_FRAMES.length - 1;
  // Still: only the last frame. Reduced: only the first and last.
  const frames = !animate ? [FAIL_FRAMES[last]] : reduced ? [FAIL_FRAMES[0], FAIL_FRAMES[last]] : FAIL_FRAMES;

  const slot = (name: Slot) =>
    frames.map(({ frame, from, to }) => {
      const Part = ART[frame][name];
      if (!Part) return null;
      return animate ? (
        <Shown
          key={frame}
          clock={clock}
          from={from}
          to={to}
          drift={name === 'hero' ? DRIFT[frame] : undefined}
          fade={reduced ? (frame === FAIL_FRAMES[0].frame ? 'out' : 'in') : undefined}
          testID={`filmy-fail-${name}-${frame}`}
        >
          <Part Move={SkyMove} />
        </Shown>
      ) : (
        <Part key={frame} Move={SkyMove} />
      );
    });

  return (
    <>
      <P.FilmyLastLifeSkyScene />
      <P.FilmyBackdropScene Move={SkyMove} />
      {slot('crocodile')}
      <P.FilmyCalmCliffScene />
      {slot('effects')}
      {slot('hero')}
    </>
  );
}
