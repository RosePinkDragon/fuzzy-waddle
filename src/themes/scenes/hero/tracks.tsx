/**
 * Keyframe tracks for a beat (#204): named parts of ported art (`data-move`) travel, turn and fade at full size
 * along poses on the beat's clock. Nothing is scaled. The frame player drives them.
 */
import { createContext, useContext, type ComponentType, type ReactNode } from 'react';
import { useAnimatedProps, type SharedValue } from 'react-native-reanimated';
import { G } from 'react-native-svg';

import { Still, type MoveProps, type SceneMove } from '../move';
import { AnimatedG, groupProps, INHERITED, matrixOf } from './motion';
import type { TimeTable } from '@/themes/motion';

/** A move from the art as drawn: a shift, a turn (degrees) about the track's pivot, and an opacity. */
export interface Pose {
  x?: number;
  y?: number;
  r?: number;
  o?: number;
}

/**
 * The pose reached at a time of the beat, in ms, and how the part gets there from the key before: steadily,
 * speeding up (`in`), slowing down (`out`), both (`inOut`, #215), or by a jump at that time (`step`).
 */
export type Key = readonly [at: number, pose: Pose, ease?: 'in' | 'out' | 'inOut' | 'step'];

/** Poses keyed together, a whole pose at a time. */
export interface KeyTrack {
  pivot?: readonly [number, number];
  keys: readonly Key[];
  /**
   * The only times the part may show, in ms: those of a part around it that comes and goes. A part's own paint
   * beats the one around it, so it would show outside them (#250).
   */
  only?: readonly [from: number, to: number];
}

/** One amount of a pose keyed on its own: the value reached at a time, and how it got there. */
export type Stop = readonly [at: number, value: number, ease?: Key[2]];

/** Amounts keyed apart (#215), for a part whose shift and turn ease differently over the same time. */
export interface ChannelTrack {
  pivot?: readonly [number, number];
  channels: Partial<Readonly<Record<keyof Pose, readonly Stop[]>>>;
}

export type Track = KeyTrack | ChannelTrack;

/** Where the old time `t` falls after `table`, to 1 ms. Past its last point the last line carries on. */
export function warpAt(table: TimeTable, t: number): number {
  let i = 1;
  while (i < table.length - 1 && table[i][0] < t) i++;
  const [[a, from], [b, to]] = [table[i - 1], table[i]];
  return Math.round(from + ((t - a) * (to - from)) / (b - a));
}

/** `tracks` with every key moved to its new time (#236). Poses and eases stay as they are. */
export function warpTracks<T extends Track>(tracks: Readonly<Record<string, T>>, table: TimeTable): Record<string, T> {
  const moved = <K extends Key | Stop>(keys: readonly K[]) => keys.map(([at, ...rest]) => [warpAt(table, at), ...rest] as unknown as K);
  return Object.fromEntries(
    Object.entries(tracks).map(([name, track]: [string, Track]) => {
      const next: Track =
        'keys' in track
          ? { ...track, keys: moved(track.keys) }
          : { ...track, channels: Object.fromEntries(Object.entries(track.channels).map(([c, stops]) => [c, moved<Stop>(stops)])) };
      return [name, next as T];
    }),
  );
}

/** The same for every layer of a beat that keys its layers apart. */
export function warpLayers<K extends string, L extends { tracks: Readonly<Record<string, Track>> }>(
  layers: Readonly<Record<K, L>>,
  table: TimeTable,
): Record<K, L> {
  return Object.fromEntries(
    (Object.entries(layers) as [K, L][]).map(([slot, layer]) => [slot, { ...layer, tracks: warpTracks(layer.tracks, table) }]),
  ) as Record<K, L>;
}

/** How far along a segment is at `u` (0 to 1) of its time. */
function eased(u: number, ease: Key[2]): number {
  'worklet';
  if (ease === 'in') return u * u;
  if (ease === 'out') return 1 - (1 - u) * (1 - u);
  if (ease === 'inOut') return u * u * (3 - 2 * u);
  return u;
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
    u = eased((t - at) / (keys[next][0] - at), keys[next][2]);
  }
  const mix = (a: number, b: number) => a + (b - a) * u;
  return {
    x: mix(from.x ?? 0, to.x ?? 0),
    y: mix(from.y ?? 0, to.y ?? 0),
    r: mix(from.r ?? 0, to.r ?? 0),
    o: mix(from.o ?? 1, to.o ?? 1),
  };
}

/** The same rules for one amount's stops, or `rest` for an amount with none. */
function valueAt(stops: readonly Stop[] | undefined, t: number, rest: number): number {
  'worklet';
  if (!stops) return rest;
  let next = 0;
  while (next < stops.length && stops[next][0] <= t) next++;
  const [at, from] = stops[Math.max(0, next - 1)];
  if (next === 0 || next === stops.length || stops[next][2] === 'step') return from;
  return from + (stops[next][1] - from) * eased((t - at) / (stops[next][0] - at), stops[next][2]);
}

/** A track's pose at `t` ms, however it is keyed. */
export function poseOf(track: Track, t: number): Required<Pose> {
  'worklet';
  if ('keys' in track) {
    const pose = poseAt(track.keys, t);
    return track.only && (t < track.only[0] || t >= track.only[1]) ? { ...pose, o: 0 } : pose;
  }
  const { x, y, r, o } = track.channels;
  return { x: valueAt(x, t, 0), y: valueAt(y, t, 0), r: valueAt(r, t, 0), o: valueAt(o, t, 1) };
}

/**
 * Whether a track fades its part. Only then is the part's paint set: a group with a paint of its own shows it
 * whatever the frame around it says, so a hidden frame's parts would all come back.
 */
const fades = (track: Track) =>
  'keys' in track ? !!track.only || track.keys.some(([, pose]) => pose.o !== undefined) : !!track.channels.o;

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
    const pose = poseOf(track, now * ms);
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
  const pose = poseOf(track, at);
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

/**
 * Art whose whole slot follows the track called `name` (#216), over the tracks of its own parts. Make it
 * once, not in render: a new component would mount the art again.
 */
export function inTrack(name: string, Art: ComponentType<MoveProps>) {
  return function InTrack({ Move = Still }: MoveProps) {
    return (
      <Move name={name}>
        <Art Move={Move} />
      </Move>
    );
  };
}

/** The art, with the `Move` that follows `tracks`. */
export function Tracked({ Art, ...props }: TrackedProps & { Art: ComponentType<MoveProps> }) {
  return (
    <Context.Provider value={props}>
      <Art Move={Follow} />
    </Context.Provider>
  );
}
