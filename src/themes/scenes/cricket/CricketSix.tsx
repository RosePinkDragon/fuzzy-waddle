/**
 * Cricket's winning six (#205): the frames of design/source/CricketDRS on the frame player. He swings, the ball
 * sails over the stand and he jumps as confetti falls. It ends inside `winBeatMs`, before the next word, and a
 * word that was already solved shows its end, still. Everything moves at full size: nothing is scaled.
 */
import type { ReactNode } from 'react';

import { CRICKET_SIX_BEAT, MOTION } from '@/themes/motion';

import { framesOf, useFrames, type FrameBeat } from '../hero/frames';
import type { KeyTrack as Track } from '../hero/tracks';
import { Still } from '../move';
import * as P from '../ported';

type SixFrame = (typeof CRICKET_SIX_BEAT)[number]['frame'];
type Slot = 'under' | 'confetti' | 'bowler' | 'burst' | 'trail' | 'ball' | 'hero' | 'bat';

export const SIX_FRAMES = framesOf<SixFrame>(CRICKET_SIX_BEAT);

/** When the bat meets the ball: the board says India wins from then. */
export const HIT_MS = SIX_FRAMES[0].to * MOTION.winBeatMs;

/** The pieces of the six's path, which come up behind the ball one by one and fade together. */
const trail = Object.fromEntries(
  Array.from({ length: 11 }, (_, i) => {
    const at = 169 + i * 39;
    return [`six${i + 1}`, { keys: [[at, { o: 0 }], [at + 30, {}], [760, {}], [950, { o: 0 }]] } satisfies Track];
  }),
);

/** Confetti falls 12 units, one colour after another. */
const confetti = Object.fromEntries(
  [0, 30, 60, 90].map((late, i) => [
    `conf${i + 1}`,
    { keys: [[620 + late, { y: -12, o: 0 }], [760 + late, { y: -6 }], [1100, {}, 'out']] } satisfies Track,
  ]),
);

/**
 * Keyed by the mockup's `data-move` names, on the beat's 1100ms. The arms and bat are the first frame's, so
 * they turn from its raised bat through the hit.
 */
export const SIX_TRACKS: Readonly<Record<string, Track>> = {
  // Into the bat, then up over the stand.
  ball: {
    keys: [
      [0, {}],
      [130, { x: -24, y: 3 }, 'in'],
      [248, { x: 18, y: -7 }],
      [365, { x: 52, y: -24 }],
      [483, { x: 80, y: -50 }],
      [600, { x: 100, y: -84 }],
      [640, { x: 108, y: -104 }],
      [690, { x: 118, y: -130, o: 0 }],
    ],
  },
  spin: { pivot: [204, 158], keys: [[0, {}], [690, { r: 720 }]] },
  flame: { keys: [[0, {}], [130, { o: 0 }, 'step']] },
  swingArm: {
    pivot: [120, 116],
    keys: [[0, {}], [50, { r: -6 }], [130, { r: 54 }, 'in'], [200, { r: 68 }], [330, { r: 34 }], [470, {}, 'out']],
  },
  swingBat: {
    pivot: [147, 113],
    keys: [[0, {}], [50, { r: -12 }], [130, { r: 84 }, 'in'], [210, { r: 124 }], [330, { r: 64 }], [470, { r: -30 }, 'out']],
  },
  burst: { keys: [[220, {}], [330, { o: 0 }]] },
  ...trail,
  // He goes up from the crease, lands and settles.
  leap: { keys: [[650, { y: 14 }], [860, {}, 'out'], [1060, { y: 15 }, 'in'], [1100, { y: 14 }, 'out']] },
  cheerL: { pivot: [116, 111], keys: [[650, { r: -50 }], [760, {}, 'out'], [1100, { r: -6 }]] },
  cheerR: { pivot: [116, 111], keys: [[650, { r: 14 }], [760, {}, 'out'], [930, { r: -6 }], [1100, { r: 2 }]] },
  ...confetti,
};

const SIX: FrameBeat<SixFrame, Slot> = {
  id: 'cricket-six',
  frames: SIX_FRAMES,
  art: {
    before: {
      under: P.CricketSixBeforeUnderScene,
      bowler: P.CricketSixBeforeBowlerScene,
      ball: P.CricketSixBeforeBallScene,
      hero: P.CricketSixBeforeHeroScene,
      bat: P.CricketSixBeforeBatScene,
    },
    swing: {
      under: P.CricketSixHitUnderScene,
      bowler: P.CricketSixHitBowlerScene,
      burst: P.CricketSixHitBurstScene,
      trail: P.CricketSixTrailTrailScene,
      ball: P.CricketSixBeforeBallScene,
      hero: P.CricketSixHitHeroScene,
      bat: P.CricketSixBeforeBatScene,
    },
    // The ball and its path are still on their way out as he jumps.
    jump: {
      under: P.CricketSixJumpUnderScene,
      confetti: P.CricketSixJumpConfettiScene,
      bowler: P.CricketSixJumpBowlerScene,
      trail: P.CricketSixTrailTrailScene,
      ball: P.CricketSixBeforeBallScene,
      hero: P.CricketSixJumpHeroScene,
    },
  },
  tracks: SIX_TRACKS,
  ms: MOTION.winBeatMs,
  // Under reduce motion nothing holds: the first picture fades straight to the last.
  holdMs: 0,
  Move: Still,
};

interface CricketSixProps {
  animate: boolean;
  reduced: boolean;
  /** The scoreboard, drawn behind the players. */
  children: ReactNode;
}

export function CricketSix({ animate, reduced, children }: CricketSixProps) {
  const slot = useFrames(SIX, animate, reduced);
  return (
    <>
      {slot('under')}
      {slot('confetti')}
      {children}
      <P.CricketCalmStumpsScene />
      {slot('bowler')}
      {slot('burst')}
      {slot('trail')}
      {slot('ball')}
      {slot('hero')}
      {slot('bat')}
    </>
  );
}
