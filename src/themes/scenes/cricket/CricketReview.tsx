/**
 * Cricket's DRS review (#205): on an Undo a blue ball track runs from the bowler, past the stumps and away, then
 * fades (design/source/CricketDRS). It plays over the stage change on the frame player, and keys stay live.
 */
import { MOTION } from '@/themes/motion';

import { framesOf, useFrames, type FrameBeat } from '../hero/frames';
import type { Track } from '../hero/tracks';
import { Still } from '../move';
import * as P from '../ported';

/** How long the ball takes; the rest of the beat is the track fading. */
export const FLIGHT_MS = 200;

/** Where the ball is along the track, from where the mockup has it past the stumps: `[ms, x, y]`. */
const FLIGHT = [
  [0, 270, 10],
  [38, 222, 38],
  [71, 177, 53],
  [99, 136, 56],
  [126, 98, 46],
  [158, 55, 27],
  [FLIGHT_MS, 0, 0],
] as const;

const fadeAway = [
  [FLIGHT_MS, {}],
  [MOTION.reliefMs, { o: 0 }],
] as const;

/** The keys are the mockup's `data-move` names. Each piece of the track comes up as the ball passes over it. */
export const REVIEW_TRACKS: Readonly<Record<string, Track>> = {
  drsBall: { keys: [...FLIGHT.map(([at, x, y]) => [at, { x, y }] as const), ...fadeAway] },
  ...Object.fromEntries(
    FLIGHT.slice(1).map(([at], i) => [`drs${i + 1}`, { keys: [[FLIGHT[i][0], { o: 0 }], [at, {}], ...fadeAway] } satisfies Track]),
  ),
};

const REVIEW: FrameBeat<'track', 'track'> = {
  id: 'cricket-review',
  frames: framesOf<'track'>([{ frame: 'track', share: 1 }]),
  art: { track: { track: P.CricketReviewEffectsScene } },
  tracks: REVIEW_TRACKS,
  ms: MOTION.reliefMs,
  holdMs: 0,
  Move: Still,
};

/** Plays once as it mounts. The scene doesn't mount it under reduce motion. */
export function CricketReview() {
  const slot = useFrames(REVIEW, true, false);
  return <>{slot('track')}</>;
}
