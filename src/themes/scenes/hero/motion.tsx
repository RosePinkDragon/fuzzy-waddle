/**
 * How the hero's scenes move (#189), for Filmy now and later themes. A repeating clock drives a set of
 * loops (a scene may have more than one, #192), and each moving part derives only a transform and an opacity
 * from it, on the UI thread: no path is redrawn and nothing re-renders per frame. At rest every part is
 * exactly its still.
 *
 * react-native-svg's native group can drop a `matrix` on a later React commit once its animation has
 * settled, so a part must settle as its still or invisible.
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { G } from 'react-native-svg';

import { timing } from '@/components/motion';

type Point = readonly [number, number];

/**
 * A move from a part's still pose. `rotate` (degrees), `scale` (added to 1) and `stretch` (added to 1, sideways
 * only) are about `pivot`.
 */
export interface Offset {
  dx?: number;
  dy?: number;
  rotate?: number;
  scale?: number;
  stretch?: number;
  pivot?: Point;
}

/**
 * One part's loop: the amounts it reaches, and the shape of a cycle. `swing` goes both ways, `breathe` goes
 * out and back, `ramp` runs out and starts again, and `blink` jumps there for a moment in mid-cycle. All
 * start and end at the still (a ramp by restarting).
 */
export interface Loop extends Offset {
  shape: 'swing' | 'breathe' | 'ramp' | 'blink';
  /**
   * Added to an opacity of 1 at the far end of the shape. It fades each drawn shape's fill and stroke, not the
   * group: on Android a group that isn't fully opaque is drawn through a bitmap the size of the scene.
   */
  opacity?: number;
  /** Whole cycles in one round of the clock (1 by default), so nothing jumps when the clock wraps. */
  cycles?: number;
  /** Where in its cycle the part starts, 0 to 1. Such a part is off its still while the clock runs. */
  offset?: number;
}

/** Half the share of a cycle a blink stays shut. */
const BLINK_HALF = 0.02;

/** How far along its amounts a loop is, at `phase` (0 to 1) of a cycle. */
export function loopAt(shape: Loop['shape'], phase: number): number {
  'worklet';
  if (shape === 'swing') return Math.sin(2 * Math.PI * phase);
  if (shape === 'breathe') return (1 - Math.cos(2 * Math.PI * phase)) / 2;
  if (shape === 'blink') return Math.abs(phase - 0.5) < BLINK_HALF ? 1 : 0;
  return phase;
}

/** Where a loop is in its own cycle when its clock is at `round` (0 to 1). */
export function phaseOf(loop: Loop, round: number): number {
  'worklet';
  return (round * (loop.cycles ?? 1) + (loop.offset ?? 0)) % 1;
}

/** The SVG matrix for a move: translate to the pivot, stretch, scale and rotate, translate back, then shift. */
export function matrixOf(dx: number, dy: number, rotate: number, scale: number, pivot: Point, stretch = 0): number[] {
  'worklet';
  const radians = (rotate * Math.PI) / 180;
  const cos = Math.cos(radians) * scale;
  const sin = Math.sin(radians) * scale;
  const a = cos * (1 + stretch);
  const b = sin * (1 + stretch);
  const c = 0 - sin;
  const [x, y] = pivot;
  return [a, b, c, cos, x + dx - a * x - c * y, y + dy - b * x - cos * y];
}

/**
 * The matrix of a part `s` along its loop and `gone` of the way to where it is away. The loop turns and sizes
 * the part about its own pivot, the travel does the same about its own to the result, and the loop's shift is
 * added last. So a part whose loop and travel have different pivots never jumps as a change starts or ends.
 */
export function movedBy(loop: Offset | undefined, s: number, away: Offset | undefined, gone: number): number[] {
  'worklet';
  // `+ 0` turns a -0 into 0.
  const dx = (loop?.dx ?? 0) * s + 0;
  const dy = (loop?.dy ?? 0) * s + 0;
  const own = matrixOf(
    away ? 0 : dx,
    away ? 0 : dy,
    (loop?.rotate ?? 0) * s + 0,
    1 + (loop?.scale ?? 0) * s,
    loop?.pivot ?? [0, 0],
    (loop?.stretch ?? 0) * s,
  );
  if (!away) return own;
  const [a, b, c, d, e, f] = own;
  const [A, B, C, D, E, F] = matrixOf(
    (away.dx ?? 0) * gone,
    (away.dy ?? 0) * gone,
    (away.rotate ?? 0) * gone,
    1 + (away.scale ?? 0) * gone,
    away.pivot ?? [0, 0],
  );
  return [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E + dx, B * e + D * f + F + dy];
}

const WEB = Platform.OS === 'web';

interface GroupMove {
  opacity: number;
  transform?: string;
  matrix?: number[];
  fillOpacity?: number;
  strokeOpacity?: number;
}

/**
 * The props that move an SVG group. The web shape reads a `transform` string; the native group takes only a
 * `matrix`, which Reanimated passes straight to it. `paint` fades the fills and strokes inside the group.
 */
export function groupProps(matrix: number[], opacity: number, paint?: number): GroupMove {
  'worklet';
  const move: GroupMove = WEB ? { transform: `matrix(${matrix.join(' ')})`, opacity } : { matrix, opacity };
  if (paint !== undefined) {
    move.fillOpacity = paint;
    move.strokeOpacity = paint;
  }
  return move;
}

/**
 * A native group only hands its children the props it was rendered with, so a group whose paint is animated
 * is rendered with them too.
 */
export const INHERITED = { fillOpacity: 1, strokeOpacity: 1 };

export const AnimatedG = Animated.createAnimatedComponent(G);

/** The scene's loop clock: where the cycle is (0 to 1), and how much of each loop's amounts shows (0 to 1). */
export interface StageClock {
  phase: SharedValue<number>;
  amplitude: SharedValue<number>;
}

interface MovingProps {
  /** The part's loop, driven by the scene's `clock`. */
  loop?: Loop;
  clock: StageClock;
  /** Where the part is when its stage is wholly gone: it travels from or to there as `presence` changes. */
  away?: Offset;
  /** 1 when the part's stage is fully shown, 0 when it is gone. */
  presence?: SharedValue<number>;
  /** Also fade with `presence`, or with `paint` where the fade has a time of its own. */
  fade?: boolean;
  paint?: SharedValue<number>;
  testID?: string;
  children: ReactNode;
}

/** A group that moves with its loop and its stage change. */
export function Moving({ loop, clock, away, presence, fade, paint, testID, children }: MovingProps) {
  // A part with no loop must not capture the clock: Reanimated would update it on every frame.
  const phase = loop ? clock.phase : undefined;
  const amplitude = loop ? clock.amplitude : undefined;
  const animatedProps = useAnimatedProps(() => {
    const here = presence ? presence.get() : 1;
    const gone = 1 - here;
    const s = loop && phase && amplitude ? loopAt(loop.shape, phaseOf(loop, phase.get())) * amplitude.get() : 0;
    const matrix = movedBy(loop, s, away, gone);
    const shown = paint ? paint.get() : here;
    return groupProps(matrix, fade ? shown : 1, loop?.opacity === undefined ? undefined : 1 + loop.opacity * s);
  });

  return (
    <AnimatedG {...(loop?.opacity !== undefined && INHERITED)} animatedProps={animatedProps} testID={testID}>
      {children}
    </AnimatedG>
  );
}

/**
 * A repeating clock, `periodMs` a round. When `stage` changes, the old round runs on while its amplitude
 * fades out over `dieMs`, and after `delayMs` the new one starts from rest, so no part jumps. While `running`
 * is false the amplitude is 0, from the first render, so every part is its still, offset ones too. With `restMs`
 * the round runs on while its amplitude fades out over that long, and nothing new starts (#250).
 */
export function useStageLoop(
  stage: string,
  periodMs: number,
  running: boolean,
  delayMs: number,
  dieMs = delayMs,
  restMs?: number,
): StageClock {
  const phase = useSharedValue(0);
  const amplitude = useSharedValue(0);

  useEffect(
    () => () => {
      cancelAnimation(phase);
      cancelAnimation(amplitude);
    },
    [phase, amplitude],
  );

  useEffect(() => {
    if (!running) {
      cancelAnimation(phase);
      cancelAnimation(amplitude);
      phase.set(0);
      amplitude.set(0);
      return;
    }
    if (restMs !== undefined) {
      amplitude.set(withTiming(0, timing(restMs)));
      return;
    }
    const start = () => {
      phase.set(0);
      amplitude.set(1);
      const cycle = withTiming(1, { ...timing(periodMs), easing: Easing.linear });
      phase.set(withRepeat(cycle, -1, false, undefined, ReduceMotion.Never));
    };
    if (delayMs === 0) {
      start();
      return;
    }
    amplitude.set(withTiming(0, timing(dieMs)));
    const wait = setTimeout(start, delayMs);
    return () => clearTimeout(wait);
  }, [stage, periodMs, running, delayMs, dieMs, restMs, phase, amplitude]);

  return { phase, amplitude };
}

/**
 * A clock of its own for what moves under every stage (Filmy's sky, Cricket's ground), which a stage change
 * never restarts. `Clock` runs it, `Move` moves the art's named parts that have a loop in `loops`, and
 * `useClock` hands the clock to a part drawn live (Tyohar's diya flames).
 */
export function steadyClock(periodMs: number, loops: Readonly<Record<string, Loop>>) {
  const Context = createContext<StageClock | null>(null);

  function Clock({ running, children }: { running: boolean; children: ReactNode }) {
    const clock = useStageLoop('steady', periodMs, running, 0);
    return <Context.Provider value={clock}>{children}</Context.Provider>;
  }

  const useClock = () => useContext(Context)!;

  function Move({ name, children }: { name: string; children: ReactNode }) {
    const clock = useClock();
    const loop = loops[name];
    if (!loop) return <>{children}</>;
    return (
      <Moving loop={loop} clock={clock}>
        {children}
      </Moving>
    );
  }

  return { Clock, Move, useClock };
}

export interface StageChange<S> {
  shown: S;
  /** The stage still on its way out, or null when `shown` is drawn alone, as it is after any snap. */
  from: S | null;
  /** How long the change to `shown` takes: 0 after a snap. It stays set once the change has ended. */
  ms: number;
  /** The stage that change left. It stays set, as `ms` does. */
  was: S | null;
  /** The stage that was still on its way out as that change cut in, or null. */
  over: S | null;
  cut: number;
}

/**
 * Follows the stage on screen. With `animate`, the stage it left stays on for `msFor` the change. As `cut`
 * changes, a change under way that `cuts` picks ends at once.
 */
export function useStageChange<S>(
  shown: S,
  animate: boolean,
  msFor: (from: S, to: S) => number,
  cut = 0,
  cuts?: (from: S, to: S) => boolean,
): StageChange<S> {
  const snapped: StageChange<S> = { shown, from: null, ms: 0, was: null, over: null, cut };
  const [change, setChange] = useState<StageChange<S>>(snapped);
  if (change.shown !== shown) {
    setChange(animate ? { ...snapped, from: change.shown, ms: msFor(change.shown, shown), was: change.shown, over: change.from } : snapped);
  } else if (change.cut !== cut) {
    setChange(change.from !== null && cuts?.(change.from, shown) ? snapped : { ...change, cut });
  }

  useEffect(() => {
    if (change.from === null) return;
    const done = setTimeout(() => setChange((c) => ({ ...c, from: null })), change.ms);
    return () => clearTimeout(done);
  }, [change.shown, change.from, change.ms]);

  return change;
}
