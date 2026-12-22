/**
 * Keyframe tracks for a beat (#204): named parts of ported art (`data-move`) travel, turn and fade at full size
 * along poses on the beat's clock. Nothing is scaled. The frame player drives them.
 */
import { createContext, useContext, type ComponentType, type ReactNode } from 'react';
import { useAnimatedProps, type SharedValue } from 'react-native-reanimated';
import { G } from 'react-native-svg';

import type { MoveProps, SceneMove } from '../move';
import { AnimatedG, groupProps, INHERITED, matrixOf } from './motion';

/** A move from the art as drawn: a shift, a turn (degrees) about the track's pivot, and an opacity. */
export interface Pose {
  x?: number;
  y?: number;
  r?: number;
  o?: number;
}

/**
 * The pose reached at a time of the beat, in ms, and how the part gets there from the key before: steadily,
 * speeding up (`in`), slowing down (`out`), or by a jump at that time (`step`).
 */
export type Key = readonly [at: number, pose: Pose, ease?: 'in' | 'out' | 'step'];

export interface Track {
  pivot?: readonly [number, number];
  keys: readonly Key[];
}

/** Where a track is at `t` ms. It holds its first pose before the first key, and its last after the last. */
export function poseAt(keys: readonly Key[], t: number): Required<Pose> {
  'worklet';
  let next = 0;
  while (next < keys.length && keys[next][0] <= t) next++;
  const [at, from] = keys[Math.max(0, next - 1)];
  let to = from;
  let u = 0;
  if (next > 0 && next < keys.length && keys[next][2] !== 'step') {
    to = keys[next][1];
    u = (t - at) / (keys[next][0] - at);
    if (keys[next][2] === 'in') u = u * u;
    if (keys[next][2] === 'out') u = 1 - (1 - u) * (1 - u);
  }
  const mix = (a: number, b: number) => a + (b - a) * u;
  return {
    x: mix(from.x ?? 0, to.x ?? 0),
    y: mix(from.y ?? 0, to.y ?? 0),
    r: mix(from.r ?? 0, to.r ?? 0),
    o: mix(from.o ?? 1, to.o ?? 1),
  };
}

/**
 * Whether a track fades its part. Only then is the part's paint set: a group with a paint of its own shows it
 * whatever the frame around it says, so a hidden frame's parts would all come back.
 */
const fades = (track: Track) => track.keys.some(([, pose]) => pose.o !== undefined);

const matrixAt = (track: Track, pose: Required<Pose>) => {
  'worklet';
  return matrixOf(pose.x, pose.y, pose.r, 1, track.pivot ?? [0, 0]);
};

interface FollowingProps {
  track: Track;
  clock: SharedValue<number>;
  ms: number;
  /** When the part's frame shows, on the clock: a part that fades is hidden outside it. */
  from: number;
  to: number;
  children: ReactNode;
}

function Following({ track, clock, ms, from, to, children }: FollowingProps) {
  const fading = fades(track);
  const animatedProps = useAnimatedProps(() => {
    const now = clock.get();
    const pose = poseAt(track.keys, now * ms);
    // Faded through its paint, never the group (see `Loop.opacity`).
    return groupProps(matrixAt(track, pose), 1, fading ? (now >= from && now < to ? pose.o : 0) : undefined);
  });
  return (
    <AnimatedG {...(fading && INHERITED)} animatedProps={animatedProps}>
      {children}
    </AnimatedG>
  );
}

/** A pose that stays: a plain group, so nothing is animated. */
function Held({ track, at, children }: { track: Track; at: number; children: ReactNode }) {
  const pose = poseAt(track.keys, at);
  const paint = pose.o < 1 ? { fillOpacity: pose.o, strokeOpacity: pose.o } : null;
  return (
    <G transform={`matrix(${matrixAt(track, pose).join(' ')})`} {...paint}>
      {children}
    </G>
  );
}

interface TrackedProps {
  tracks: Readonly<Record<string, Track>>;
  /** The beat's clock (0 to 1), or a time in ms to hold. */
  time: SharedValue<number> | number;
  ms: number;
  /** When the art shows, on the clock. */
  from: number;
  to: number;
  /** Draws the parts with no track. */
  Still: SceneMove;
}

const Context = createContext<TrackedProps | null>(null);

/** One `Move` for every scene, so a part is never mounted again. */
function Follow({ name, children }: { name: string; children: ReactNode }) {
  const { tracks, time, ms, from, to, Still } = useContext(Context)!;
  const track = tracks[name];
  if (!track) return <Still name={name}>{children}</Still>;
  return typeof time === 'number' ? (
    <Held track={track} at={time}>
      {children}
    </Held>
  ) : (
    <Following track={track} clock={time} ms={ms} from={from} to={to}>
      {children}
    </Following>
  );
}

/** The art, with the `Move` that follows `tracks`. */
export function Tracked({ Art, ...props }: TrackedProps & { Art: ComponentType<MoveProps> }) {
  return (
    <Context.Provider value={props}>
      <Art Move={Follow} />
    </Context.Provider>
  );
}
