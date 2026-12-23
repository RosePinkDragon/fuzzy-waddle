/**
 * Tyohar's fireworks (#224, design/source/TyoharFireworks), on a layer of their own behind the scene. Two
 * launchers: each waits a random gap, picks a spot and a kind it didn't just use, sends a rocket up and bursts.
 * A launch is one linear run of a frame number on the UI thread, and the callback at its end starts the next, as
 * Safar's train does, so React renders nothing for it. Only the frame on show is drawn: its paths change once a
 * frame and not at all in a gap. Nothing fades or scales. Under reduce motion, two bursts stand still.
 *
 * The bomb's bang ends the show (#225): nothing more goes up, a climbing rocket goes out, and bursts already in
 * the sky are cut short. A run that was already lost has no fireworks at all.
 *
 * A solved word (#227) ends the show the same way and sends up three bursts of its own, once each. A word that
 * was already solved shows them still, as they stand at the end, and reduce motion fades to that picture.
 */
import { memo, useEffect, useState, type ReactNode } from 'react';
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
  WIN_BURSTS,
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

/** Draws what a show's frame number says, at its spot. */
function Flipbook({ at, kind, site, sites, testID }: Show & { sites: readonly (readonly [number, number])[]; testID: string }) {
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
    <AnimatedG animatedProps={place} testID={testID}>
      {paths.map((animatedProps, i) => (
        <AnimatedPath key={i} animatedProps={animatedProps} />
      ))}
    </AnimatedG>
  );
}

function Launcher({ id, sites, kind: first, waitMs, out }: (typeof LAUNCHERS)[number] & { out: boolean }) {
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
    if (out) putOut(at, kind.get());
  }, [out, at, kind]);

  return <Flipbook at={at} kind={kind} site={site} sites={sites} testID={`firework-${id}`} />;
}

/** One of the win's bursts: its rocket is on the way up as the word is solved, and it bursts once. */
function WinShot({ kind: which, x, y, atMs }: (typeof WIN_BURSTS)[number]) {
  const at = useSharedValue(IDLE);
  const kind = useSharedValue<number>(which);
  const site = useSharedValue(0);

  useEffect(() => {
    const end = KINDS[which].frames;
    at.set(-atMs / FRAME_MS);
    at.set(withTiming(end, { duration: atMs + end * FRAME_MS, ...LINEAR }));
    return () => cancelAnimation(at);
  }, [at, which, atMs]);

  return <Flipbook at={at} kind={kind} site={site} sites={[[x, y]]} testID={`firework-win-${atMs}`} />;
}

function Burst({ kind, x, y, frame }: { kind: number; x: number; y: number; frame: number }) {
  return (
    <G transform={`translate(${x} ${y})`}>
      {burstFrame(kind, frame).map((d, i) => d !== '' && <Path key={i} d={d} fill={KINDS[kind].colors[i]} />)}
    </G>
  );
}

const Stills = () => STILL_BURSTS.map((burst) => <Burst key={burst.kind} {...burst} />);

/** The win's bursts as they stand when its beat ends. */
const WonStills = () =>
  WIN_BURSTS.map(({ atMs, ...burst }) => (
    <Burst key={atMs} {...burst} frame={Math.floor((MOTION.tyoharWinBeatMs - atMs) / FRAME_MS)} />
  ));

/** Still art that fades once, from one opacity to another, under reduce motion. */
function Fade({ from, to, delayMs = 0, testID, children }: { from: number; to: number; delayMs?: number; testID: string; children: ReactNode }) {
  const paint = useSharedValue(from);
  useEffect(() => {
    paint.set(withDelay(delayMs, withTiming(to, { duration: MOTION.reducedFadeMs, ...LINEAR }), ReduceMotion.Never));
  }, [paint, to, delayMs]);
  const animatedProps = useAnimatedProps(() => groupProps(matrixOf(0, 0, 0, 1, [0, 0]), 1, paint.get()));
  return (
    <AnimatedG {...INHERITED} animatedProps={animatedProps} testID={testID}>
      {children}
    </AnimatedG>
  );
}

/** Counts the solved words that are over, so the launchers start afresh after each. */
function useRound(solved: boolean): number {
  const [seen, setSeen] = useState({ solved, round: 0 });
  if (seen.solved !== solved) setSeen({ solved, round: seen.round + (solved ? 0 : 1) });
  return seen.round;
}

/** The show takes nothing from the game but its ends, so a guess, a stage change or an Undo leaves it running. */
export const TyoharSky = memo(
  function TyoharSky({ stage, animate, facts, moment }: SkyProps) {
    const reduced = useReduceMotion();
    const bang = stage === 'out';
    const solved = !!facts?.solved;
    // It was solved while on screen, so the win plays.
    const won = !!moment?.solvedFrom;
    const round = useRound(solved);
    // A run that was already lost: the lights are out.
    if (bang && !animate) return null;
    if (solved && !won) return <WonStills />;
    if (reduced) {
      // The blast's picture holds, then fades in, and the stills go as it does.
      if (bang) {
        return (
          <Fade from={1} to={0} delayMs={MOTION.failHoldReducedMs} testID="firework-stills">
            <Stills />
          </Fade>
        );
      }
      if (!solved) return <Stills />;
      return (
        <>
          <Fade from={1} to={0} testID="firework-stills">
            <Stills />
          </Fade>
          <Fade from={0} to={1} testID="firework-won">
            <WonStills />
          </Fade>
        </>
      );
    }
    return (
      <>
        {LAUNCHERS.map((launcher) => (
          <Launcher key={`${round}-${launcher.id}`} {...launcher} out={bang || solved} />
        ))}
        {solved && WIN_BURSTS.map((burst) => <WinShot key={burst.atMs} {...burst} />)}
      </>
    );
  },
  (was, next) =>
    (was.stage === 'out') === (next.stage === 'out') &&
    !!was.facts?.solved === !!next.facts?.solved &&
    !!was.moment?.solvedFrom === !!next.moment?.solvedFrom,
);
