/**
 * The frame player of a living scene (#189, shared by themes since #202): a storyboard's frames in named
 * slots on one clock, shown and hidden through their paint. A theme gives it the art and the timings. Named
 * parts may also move along tracks on the same clock (#204, `./tracks`). A beat that may not animate is its
 * last frame, still. A still last frame is as its tracks leave it, so what has gone by then stays gone.
 */
import { Fragment, useEffect, type ComponentType, type ReactNode } from 'react';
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
import { MOTION } from '@/themes/motion';

import type { MoveProps, SceneMove } from '../move';
import { AnimatedG, groupProps, INHERITED, matrixOf } from './motion';
import { Tracked, type Track } from './tracks';

/** When each frame starts and ends, on a clock of 0 to 1. The last one stays. */
export function framesOf<F extends string>(beat: readonly { readonly frame: F; readonly share: number }[]) {
  return beat.map(({ frame, share }, i) => {
    const from = beat.slice(0, i).reduce((sum, f) => sum + f.share, 0);
    return { frame, from, to: i === beat.length - 1 ? 2 : from + share };
  });
}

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

export interface FrameBeat<F extends string, Slot extends string> {
  /** Starts the frames' test ids. */
  id: string;
  /** From `framesOf`. */
  frames: ReturnType<typeof framesOf<F>>;
  /** Each frame's art, by slot. The `hero` slot is the recurring hero's. */
  art: Record<F, Partial<Record<Slot, ComponentType<MoveProps>>>>;
  /** How far down a frame's hero travels, from its start to its end. */
  drift?: Partial<Record<F, readonly [number, number]>>;
  /**
   * Art that stays on through the whole beat, by slot: only its tracks move it, and the still picture is as they
   * leave it. A slot with a cast has no frame art.
   */
  cast?: Partial<Record<Slot, ComponentType<MoveProps>>>;
  /** Keyframes for the art's named parts, on the beat's clock. */
  tracks?: Readonly<Record<string, Track>>;
  /** A cast slot's own keyframes instead, for art whose part names another slot also uses (#215). */
  castTracks?: Partial<Record<Slot, Readonly<Record<string, Track>>>>;
  /** How long the beat takes. */
  ms: number;
  /** How long reduce motion holds the first frame before it fades to the last. */
  holdMs: number;
  /** Draws the art's named parts. */
  Move: SceneMove;
}

/** Plays a beat, and returns what draws a slot of it. The scene calls it in drawing order. */
export function useFrames<F extends string, Slot extends string>(beat: FrameBeat<F, Slot>, animate: boolean, reduced: boolean) {
  const { id, frames: all, art, drift, cast, tracks, castTracks, ms, holdMs, Move } = beat;
  const clock = useSharedValue(animate ? 0 : 1);
  useEffect(() => {
    if (!animate) return;
    clock.set(0);
    clock.set(
      reduced
        ? withDelay(holdMs, withTiming(1, timing(MOTION.reducedFadeMs)), ReduceMotion.Never)
        : withTiming(1, { ...timing(ms), easing: Easing.linear }),
    );
    return () => cancelAnimation(clock);
  }, [animate, reduced, ms, holdMs, clock]);

  const last = all.length - 1;
  // Still: only the last frame. Reduced: only the first and last.
  const frames = !animate ? [all[last]] : reduced ? [all[0], all[last]] : all;

  /** The art, on show from `from` to `to`, with its tracks followed at `time`. */
  const tracked = (Art: ComponentType<MoveProps>, time: SharedValue<number> | number, from = 0, to = 2, own = tracks) =>
    own ? <Tracked Art={Art} tracks={own} time={time} from={from} to={to} ms={ms} Still={Move} /> : <Art Move={Move} />;
  const moving = animate && !reduced;
  /** The art as the beat leaves it: its tracks held at their ends. */
  const ended = (Art: ComponentType<MoveProps>, own = tracks) => tracked(Art, ms, 0, 2, own);

  return function drawSlot(name: Slot) {
    const Whole: ComponentType<MoveProps> | undefined = cast?.[name];
    if (Whole) {
      const own = castTracks?.[name] ?? tracks;
      if (!animate) return ended(Whole, own);
      const on = { clock, from: 0, to: 2, testID: `${id}-${name}-cast` };
      if (!reduced) return <Shown {...on}>{tracked(Whole, clock, 0, 2, own)}</Shown>;
      // The beat's two ends crossfade: the cast as the beat starts, and as it is left.
      return (
        <>
          <Shown {...on} fade="out">
            {tracked(Whole, 0, 0, 2, own)}
          </Shown>
          <Shown {...on} testID={`${id}-${name}-end`} fade="in">
            {ended(Whole, own)}
          </Shown>
        </>
      );
    }
    return frames.map(({ frame, from, to }) => {
      const Part: ComponentType<MoveProps> | undefined = art[frame][name];
      if (!Part) return null;
      return animate ? (
        <Shown
          key={frame}
          clock={clock}
          from={from}
          to={to}
          drift={name === 'hero' ? drift?.[frame] : undefined}
          fade={reduced ? (frame === all[0].frame ? 'out' : 'in') : undefined}
          testID={`${id}-${name}-${frame}`}
        >
          {moving ? tracked(Part, clock, from, to) : frame === all[last].frame ? ended(Part) : <Part Move={Move} />}
        </Shown>
      ) : (
        <Fragment key={frame}>{ended(Part)}</Fragment>
      );
    });
  };
}
