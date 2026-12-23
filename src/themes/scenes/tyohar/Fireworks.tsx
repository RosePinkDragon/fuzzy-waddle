/**
 * Tyohar's fireworks (#224, design/source/TyoharFireworks), on a layer of their own behind the scene. Two
 * launchers: each waits a random gap, picks a spot and a kind it didn't just use, sends a rocket up and bursts.
 * A launch is one linear run of a frame number on the UI thread, and the callback at its end starts the next, as
 * Safar's train does, so React renders nothing for it. Only the frame on show is drawn: its paths change once a
 * frame and not at all in a gap. Nothing fades or scales. Under reduce motion, two bursts stand still.
 *
 * The bomb's bang ends the show (#225): nothing more goes up, a climbing rocket goes out, and bursts already in
 * the sky are cut short. A run that was already lost has no fireworks at all.
 */
import { memo, useEffect } from 'react';
import { Platform } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { G, Path } from 'react-native-svg';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { MOTION } from '@/themes/motion';

import type { SkyProps } from '../../types';
import { AnimatedG, groupProps, INHERITED, matrixOf } from '../hero/motion';
import {
  burstFrame,
  KINDS,
  ROCKET_COLORS,
  ROCKET_FRAMES,
  rocketFrame,
  rocketY,
  SITES,
  STILL_BURSTS,
} from './fireworks';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const WEB = Platform.OS === 'web';

/**
 * The props that draw one path. react-native-svg's web shapes ignore a colour string set after they mount, so
 * on the web the colour is a style.
 */
export function painted(d: string, fill: string, web = WEB): { d: string; fill?: string; style?: { fill: string } } {
  'worklet';
  return web ? { d, style: { fill } } : { d, fill };
}

const FRAME_MS = MOTION.fireworkFrameMs;
const GAP_MIN_MS = MOTION.fireworkGapMinMs;
const GAP_MAX_MS = MOTION.fireworkGapMaxMs;

/** The shapes of one frame: three paths, any of them empty. */
type Shot = readonly (readonly [d: string, fill: string])[];

const NOTHING: Shot = KINDS[0].colors.map((fill) => ['', fill] as const);

const ROCKET: readonly Shot[] = Array.from({ length: ROCKET_FRAMES }, (_, n) => {
  const [head, tail] = rocketFrame(n);
  return [[head, ROCKET_COLORS[0]], [tail, ROCKET_COLORS[1]], NOTHING[2]] as const;
});

/** Every kind's flipbook: its rocket, then its burst. Worked out once. */
const FLIPBOOKS: readonly (readonly Shot[])[] = KINDS.map(({ frames, colors }, kind) => [
  ...ROCKET,
  ...Array.from({ length: frames }, (_, n) => burstFrame(kind, n).map((d, i) => [d, colors[i]] as const)),
]);

/** Each launcher's first wait, kind and spots. The kind and spot "just used" set what comes first. */
const LAUNCHERS = [
  { id: 0, sites: SITES[0], kind: 0, waitMs: MOTION.fireworkFirstLeftMs },
  { id: 1, sites: SITES[1], kind: 2, waitMs: MOTION.fireworkFirstRightMs },
];

/** The frame before the rocket, held through every gap. */
const IDLE = -ROCKET_FRAMES - 1;

interface Show {
  /** The frame: the rocket's below 0, the burst's from 0 up. */
  at: SharedValue<number>;
  kind: SharedValue<number>;
  site: SharedValue<number>;
}

/** One of the other two, after `was`. */
function another(was: number) {
  'worklet';
  return (was + 1 + Math.floor(Math.random() * 2)) % 3;
}

/** Waits `waitMs`, then sends up a rocket and bursts it, and after a fresh gap does it again. */
function launch(show: Show, waitMs: number) {
  'worklet';
  const kind = another(show.kind.get());
  show.kind.set(kind);
  show.site.set(another(show.site.get()));
  const from = -ROCKET_FRAMES - waitMs / FRAME_MS;
  const end = KINDS[kind].frames;
  show.at.set(from);
  show.at.set(
    withTiming(end, { duration: (end - from) * FRAME_MS, easing: Easing.linear, reduceMotion: ReduceMotion.Never }, (finished) => {
      'worklet';
      // Not finished means cancelled: nothing may start it again.
      if (finished) launch(show, GAP_MIN_MS + Math.random() * (GAP_MAX_MS - GAP_MIN_MS));
    }),
  );
}

const LINEAR = { easing: Easing.linear, reduceMotion: ReduceMotion.Never };

/**
 * Ends a launcher's show at the bang. A rocket climbs until then and never bursts, and a burst plays on until
 * its last sparks must be gone. Setting the clock cancels the launch, so nothing starts it again.
 */
function putOut(at: SharedValue<number>, kind: number) {
  const frame = at.get();
  if (frame < -ROCKET_FRAMES) {
    at.set(IDLE);
    return;
  }
  const rocket = frame < 0;
  const ms = rocket ? MOTION.tyoharFailBangMs : Math.min(MOTION.tyoharFailSparksGoneMs, (KINDS[kind].frames - frame) * FRAME_MS);
  const to = rocket ? Math.min(-0.01, frame + ms / FRAME_MS) : frame + ms / FRAME_MS;
  at.set(
    withTiming(to, { duration: ms, ...LINEAR }, (finished) => {
      'worklet';
      if (finished) at.set(IDLE);
    }),
  );
}

function Launcher({ id, sites, kind: first, waitMs, bang }: (typeof LAUNCHERS)[number] & { bang: boolean }) {
  const at = useSharedValue(IDLE);
  const kind = useSharedValue(first);
  const site = useSharedValue(-1);

  useEffect(() => {
    launch({ at, kind, site }, waitMs);
    return () => {
      cancelAnimation(at);
      at.set(IDLE);
    };
  }, [at, kind, site, waitMs]);

  useEffect(() => {
    if (bang) putOut(at, kind.get());
  }, [bang, at, kind]);

  // A whole number, so what reads it runs once a frame, and not at all through a gap.
  const frame = useDerivedValue(() => Math.max(Math.floor(at.get()), IDLE));
  const shot = useDerivedValue(() => FLIPBOOKS[kind.get()][frame.get() + ROCKET_FRAMES] ?? NOTHING);
  const place = useAnimatedProps(() => {
    const n = frame.get();
    const [x, y] = sites[site.get()] ?? sites[0];
    return groupProps(matrixOf(x, n < 0 ? rocketY(y, n) : y, 0, 1, [0, 0]), 1);
  });
  const paths = [
    useAnimatedProps(() => painted(...shot.get()[0])),
    useAnimatedProps(() => painted(...shot.get()[1])),
    useAnimatedProps(() => painted(...shot.get()[2])),
  ];

  return (
    <AnimatedG animatedProps={place} testID={`firework-${id}`}>
      {paths.map((animatedProps, i) => (
        <AnimatedPath key={i} animatedProps={animatedProps} />
      ))}
    </AnimatedG>
  );
}

function Stills() {
  return STILL_BURSTS.map(({ kind, x, y, frame }) => (
    <G key={kind} transform={`translate(${x} ${y})`}>
      {burstFrame(kind, frame).map((d, i) => d !== '' && <Path key={i} d={d} fill={KINDS[kind].colors[i]} />)}
    </G>
  ));
}

/** Under reduce motion the stills go as the blast's picture does: after its hold, in one short fade. */
function GoingOut() {
  const paint = useSharedValue(1);
  useEffect(() => {
    paint.set(
      withDelay(MOTION.failHoldReducedMs, withTiming(0, { duration: MOTION.reducedFadeMs, ...LINEAR }), ReduceMotion.Never),
    );
  }, [paint]);
  const animatedProps = useAnimatedProps(() => groupProps(matrixOf(0, 0, 0, 1, [0, 0]), 1, paint.get()));
  return (
    <AnimatedG {...INHERITED} animatedProps={animatedProps} testID="firework-stills">
      <Stills />
    </AnimatedG>
  );
}

/** The show takes nothing from the game but its end, so a guess, a stage change or an Undo leaves it running. */
export const TyoharSky = memo(
  function TyoharSky({ stage, animate }: SkyProps) {
    const reduced = useReduceMotion();
    const bang = stage === 'out';
    // A run that was already lost: the lights are out.
    if (bang && !animate) return null;
    if (reduced) return bang ? <GoingOut /> : <Stills />;
    return LAUNCHERS.map((launcher) => <Launcher key={launcher.id} {...launcher} bang={bang} />);
  },
  (was, next) => (was.stage === 'out') === (next.stage === 'out'),
);
