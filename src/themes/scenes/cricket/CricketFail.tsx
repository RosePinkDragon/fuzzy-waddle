/**
 * Cricket's bowled beat (#204): the frames of design/source/CricketFailBeat on the frame player. The ball hits,
 * the stumps and bails fly, the batsman is thrown up and lands on his backside, and the bowler jumps. It ends
 * inside `failBeatMs`, before the flop screen, which is the last frame 20 units lower (design/source/CricketFlop).
 * A run that was already lost shows that frame still. Everything moves at full size: nothing is scaled.
 */
import type { ReactNode } from 'react';
import { G, Path, Rect } from 'react-native-svg';

import { CRICKET_BOUNCE_TIMES, CRICKET_BOWLED_TIMES, CRICKET_FAIL_BEAT, MOTION } from '@/themes/motion';

import type { LoseSceneProps } from '../../types';
import { framesOf, useFrames, type FrameBeat } from '../hero/frames';
import { warpTracks, type KeyTrack } from '../hero/tracks';
import { Still } from '../move';
import * as P from '../ported';
import { Board } from './Board';
import { CricketStadium } from './CricketGround';

type Frame = (typeof CRICKET_FAIL_BEAT)[number]['frame'];
type Slot = 'under' | 'bowler' | 'stumps' | 'effects' | 'bat' | 'hero' | 'kit' | 'ball';

export const BOWLED_FRAMES = framesOf<Frame>(CRICKET_FAIL_BEAT);

/**
 * Keyed by the mockup's `data-move` names, on the storyboard's 900ms. What stays on (the cast: stumps, bails, bat,
 * helmet, bowler) is drawn as the last frame has it, so its poses lead there; its in-between ones are those of
 * the other frames. The rest moves within its own frame.
 */
const DRAWN_TRACKS: Readonly<Record<string, KeyTrack>> = {
  // The ball runs on from where the last life had it, into the stumps.
  ball: { keys: [[0, { x: 26 }], [110, {}, 'in']] },

  stump1: { pivot: [30, 187], keys: [[150, { x: 14, r: 52 }], [270, { x: 8, y: -3, r: 14 }, 'out'], [520, {}, 'in']] },
  stump2: { pivot: [26, 192], keys: [[150, { x: 28, y: -5, r: 88 }], [290, { x: 34, y: -34, r: 14 }, 'out'], [560, {}, 'in']] },
  stump3: {
    pivot: [58, 187],
    keys: [[150, { x: 6, r: -14 }], [270, { x: 16, r: 16 }, 'out'], [440, { x: 18, y: 1, r: 32 }], [640, {}, 'in']],
  },
  bail1: {
    pivot: [20, 196],
    keys: [[110, { x: 28, y: -60, r: -6 }], [290, { x: 10, y: -84, r: -200 }, 'out'], [620, {}, 'in']],
  },
  bail2: {
    pivot: [98, 193],
    keys: [[110, { x: -37, y: -57, r: -6 }], [300, { x: -18, y: -80, r: 200 }, 'out'], [640, { r: 360 }, 'in']],
  },
  // A full turn in the air, out of his hands.
  bat: {
    pivot: [192, 188],
    keys: [[150, { x: -16, y: -48, r: -392 }], [300, { x: 4, y: -42, r: -342 }, 'out'], [500, { x: 4, y: -2 }, 'in'], [640, {}]],
  },
  // Hidden while it is on his head. It flies off as he is thrown up and spins down.
  helmet: {
    pivot: [78, 187.5],
    keys: [
      [0, { o: 0 }],
      [150, { x: 52, y: -87, r: 334 }, 'step'],
      [280, { x: 44, y: -103, r: 324 }, 'out'],
      [500, { x: 6, y: -69, r: 292 }],
      [660, { x: 2, y: -17, r: -28 }, 'in'],
      [780, {}],
    ],
  },
  bowler: {
    keys: [[150, { y: -4 }], [270, { y: -16 }, 'out'], [420, {}, 'in'], [600, { y: -12 }, 'out'], [760, {}, 'in']],
  },

  // He flinches, is thrown up and over, and bounces as he lands.
  hero: {
    pivot: [130, 120],
    keys: [
      [0, {}],
      [110, { x: 3, y: -2 }, 'step'],
      [150, { y: 9, r: 14 }, 'step'],
      [275, { y: -16, r: -4 }, 'out'],
      [420, { x: -4, y: 33, r: 4 }, 'in'],
      [420, { y: -8 }, 'step'],
      [470, {}, 'in'],
      [520, { y: -7 }, 'out'],
      [570, {}, 'in'],
    ],
  },
  hitLegA: { pivot: [133, 134], keys: [[150, { r: 38 }], [280, {}, 'out'], [420, { r: -12 }, 'in']] },
  hitLegB: { pivot: [133, 134], keys: [[150, { r: 72 }], [280, {}, 'out'], [420, { r: 14 }, 'in']] },
  hitArmL: { pivot: [128, 109], keys: [[150, { r: -45 }], [270, { r: 8 }, 'out'], [420, { r: -55 }, 'in']] },
  hitArmR: { pivot: [128, 109], keys: [[150, { r: 5 }], [270, { r: -6 }, 'out'], [420, { r: 75 }, 'in']] },

  burst: { keys: [[300, {}], [420, { o: 0 }]] },
  // The dust is thrown outwards.
  puffA: { keys: [[420, {}], [600, { x: -20, y: -10, o: 0 }, 'out']] },
  puffB: { keys: [[420, {}], [600, { x: 20, y: -10, o: 0 }, 'out']] },
  puffC: { keys: [[420, {}], [600, { x: -18, y: 2, o: 0 }, 'out']] },
  stars: { pivot: [126, 116], keys: [[600, { r: -14 }], [750, { r: 14 }]] },
};

/** The times above are the storyboard's. These are as played (#239). */
export const BOWLED_TRACKS: Readonly<Record<string, KeyTrack>> = {
  ...warpTracks(DRAWN_TRACKS, CRICKET_BOWLED_TIMES),
  ...warpTracks({ hero: DRAWN_TRACKS.hero }, CRICKET_BOUNCE_TIMES),
};

/** When the ball has hit: the board says so from the next frame. */
export const STRUCK_MS = BOWLED_FRAMES[0].to * MOTION.failBeatMs;

const BOWLED: FrameBeat<Frame, Slot> = {
  id: 'cricket-bowled',
  frames: BOWLED_FRAMES,
  art: {
    miss: { under: P.CricketFailMissUnderScene, hero: P.CricketFailMissHeroScene, ball: P.CricketFailMissBallScene },
    hit: { under: P.CricketFailHitUnderScene, effects: P.CricketFailHitEffectsScene, hero: P.CricketFailHitHeroScene },
    land: { under: P.CricketFailLandUnderScene, effects: P.CricketFailLandEffectsScene, hero: P.CricketFailLandHeroScene },
    dazed: { under: P.CricketFailDazedUnderScene, effects: P.CricketFailDazedEffectsScene, hero: P.CricketFailDazedHeroScene },
    out: { under: P.CricketFailOutUnderScene, hero: P.CricketFailOutHeroScene },
  },
  cast: {
    bowler: P.CricketFailOutBowlerScene,
    stumps: P.CricketFailOutStumpsScene,
    bat: P.CricketFailOutBatScene,
    kit: P.CricketFailOutKitScene,
  },
  tracks: BOWLED_TRACKS,
  ms: MOTION.failBeatMs,
  holdMs: MOTION.failHoldReducedMs,
  Move: Still,
};

interface CricketFailProps {
  animate: boolean;
  reduced: boolean;
  /** The scoreboard, drawn behind the players. */
  children: ReactNode;
}

export function CricketFail({ animate, reduced, children }: CricketFailProps) {
  const slot = useFrames(BOWLED, animate, reduced);
  return (
    <>
      {slot('under')}
      {children}
      {slot('bowler')}
      {slot('stumps')}
      {slot('effects')}
      {slot('bat')}
      {slot('hero')}
      {slot('kit')}
      {slot('ball')}
    </>
  );
}

/** The flop screen's picture, 366x220: the last frame, still, with more sky above it. */
export function CricketFlop({ facts }: LoseSceneProps) {
  return (
    <>
      <Rect x="0" y="0" width="366" height="24" fill="#0A1F2E" />
      <Path d="M48 8h2v2h-2zM150 12h2v2h-2zM222 6h2v2h-2zM300 16h2v2h-2z" fill="#FFF4DC" opacity="0.65" />
      <G transform="translate(0 20)">
        <CricketStadium />
        <P.CricketCalmGroundScene />
        <CricketFail animate={false} reduced={false}>
          {facts && <Board facts={facts} animate={false} reduced={false} />}
        </CricketFail>
      </G>
    </>
  );
}
