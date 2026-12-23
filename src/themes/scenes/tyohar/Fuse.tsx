/**
 * The fuse to the sutli bomb and the spark on it (#223). Both follow the lives: the fuse is burnt up to the
 * spark, and a lost life runs the spark along it to its next place. Places and shapes come from the stage
 * mockups (`sparkByLives` in design/source/TyoharStageMotion).
 */
import { createContext, useContext, useEffect } from 'react';
import { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import { G, Path } from 'react-native-svg';

import { timing } from '@/components/motion';
import type { DangerStage } from '@/game/danger';

import { AnimatedG, groupProps, matrixOf } from '../hero/motion';
import { Still, type MoveProps } from '../move';
import * as P from '../ported';
import { Fading, mohalla } from './Mohalla';

type Point = readonly [number, number];
type Quad = readonly [Point, Point, Point];

/** The fuse is not lit yet. A lit spark's place is the lives left, 5 to 1. */
export const UNLIT = 6;

/** By the stage too: a hard challenge is calm at five lives, so the lives alone would light the fuse early. */
export function sparkPlace(stage: DangerStage, left: number): number {
  return stage === 'calm' ? UNLIT : Math.min(5, Math.max(1, left));
}

/** The fuse's knots: its start, then the spark's place at 5, 4, 3, 2 and 1 lives. */
export const KNOTS: readonly Point[] = [[66, 178], [84, 177], [112, 178.5], [146, 177.5], [190, 154], [200, 124]];

/** The curve from each knot to the next, as the mockups write it, and the last bit up to the bomb. */
const CURVES = [
  'Q75 175 84 177',
  'Q98 180.5 112 178.5',
  'Q130 175 146 177.5',
  'Q172 182 184 172Q191 165 190 154',
  'Q188 128 200 124',
  'Q206 124 209 131',
];

/** The same curves as numbers, for the spark to run along. */
const QUADS: readonly (readonly Quad[])[] = [
  [[KNOTS[0], [75, 175], KNOTS[1]]],
  [[KNOTS[1], [98, 180.5], KNOTS[2]]],
  [[KNOTS[2], [130, 175], KNOTS[3]]],
  [
    [KNOTS[3], [172, 182], [184, 172]],
    [[184, 172], [191, 165], KNOTS[4]],
  ],
  [[KNOTS[4], [188, 128], KNOTS[5]]],
];

/** The fuse split at the spark's place: what has burnt (null while unlit) and what hasn't. */
export function fuseSplit(place: number): { burnt: string | null; unburnt: string } {
  const k = UNLIT - place;
  return {
    burnt: k ? `M${KNOTS[0].join(' ')} ${CURVES.slice(0, k).join(' ')}` : null,
    unburnt: `M${KNOTS[k].join(' ')} ${CURVES.slice(k).join(' ')}`,
  };
}

/** The point on the fuse `k` knots from its start, between knots too. */
export function fusePoint(k: number): [number, number] {
  'worklet';
  const i = Math.max(0, Math.min(Math.floor(k), QUADS.length - 1));
  const along = (k - i) * QUADS[i].length;
  const j = Math.max(0, Math.min(Math.floor(along), QUADS[i].length - 1));
  const v = along - j;
  const [a, b, c] = QUADS[i][j];
  const at = (d: 0 | 1) => (1 - v) * (1 - v) * a[d] + 2 * (1 - v) * v * b[d] + v * v * c[d];
  return [at(0), at(1)];
}

export interface FuseState {
  /** Where the fuse is burnt to. It waits for the spark to get there. */
  burntTo: number;
  /** The spark's place, or the last one it had. */
  lit: number;
  /** The place it is running from, while it runs. */
  from: number | null;
  ms: number;
  reduced: boolean;
}

export const FuseContext = createContext<FuseState>({ burntTo: UNLIT, lit: 5, from: null, ms: 0, reduced: false });

const ROUND = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export function Fuse() {
  const { burnt, unburnt } = fuseSplit(useContext(FuseContext).burntTo);
  return (
    <>
      {!!burnt && <Path testID="fuse-burnt" d={burnt} stroke="#2A1036" strokeWidth="2.6" strokeDasharray="1 5" {...ROUND} />}
      <Path testID="fuse-unburnt" d={unburnt} stroke="#1A0409" strokeWidth="5.6" {...ROUND} />
      <Path d={unburnt} stroke="#E9C27A" strokeWidth="2.6" {...ROUND} />
    </>
  );
}

/** Where the ported spark is drawn: its place at four lives, which its loops also turn about. */
export const SPARK_HOME: Point = KNOTS[2];

/** The spark at `k` knots along, running there from `from`. It comes to rest with no move of its own. */
function SparkAt({ k, from, ms, Move }: { k: number; from: number | null; ms: number } & Required<MoveProps>) {
  const t = useSharedValue(from ?? k);
  useEffect(() => {
    t.set(from === null ? k : withTiming(k, timing(ms)));
  }, [k, from, ms, t]);
  const [x, y] = KNOTS[k];
  const animatedProps = useAnimatedProps(() => {
    const [ax, ay] = from === null ? [x, y] : fusePoint(t.get());
    return groupProps(matrixOf(ax - x, ay - y, 0, 1, [0, 0]), 1);
  });
  return (
    <G transform={`translate(${x - SPARK_HOME[0]} ${y - SPARK_HOME[1]})`}>
      <AnimatedG animatedProps={animatedProps} testID="spark-run">
        <P.TyoharUneasySparkScene Move={Move} />
      </AnimatedG>
    </G>
  );
}

/** The spark at its place with nothing running or fading it, for a beat that fades it itself (#227). */
export function RestingSpark({ Move = Still }: MoveProps) {
  return <SparkAt k={UNLIT - useContext(FuseContext).lit} from={null} ms={0} Move={Move} />;
}

/** The spark as a part of the stage player, so it takes each stage's loops and fades in as the fuse is lit. */
export function Spark({ Move = Still }: MoveProps) {
  const { lit, from, ms, reduced } = useContext(FuseContext);
  const clock = mohalla.useClock();
  if (!reduced) return <SparkAt k={UNLIT - lit} from={from === null ? null : UNLIT - from} ms={ms} Move={Move} />;
  // Reduce motion: nothing runs. The old place fades out as the new one fades in.
  return [from, lit].map(
    (place) =>
      place !== null && (
        <Fading key={place} shown={place === lit} fading={from !== null} ms={ms} clock={clock}>
          <SparkAt k={UNLIT - place} from={null} ms={ms} Move={Move} />
        </Fading>
      ),
  );
}
