/**
 * Safar's valley (#213): the still gorge, drawn on its own `Svg` behind the scene, and what moves in it under
 * every stage: stars, sparkles, sun rays, clouds above and below the bridge, prayer flags, far lights, mist
 * and birds. They run on one clock of their own, which a stage change never restarts
 * (design/source/SafarStageMotion). The toy train stands on the viaduct until it gets a clock of its own (#214).
 * Nothing here changes size: stars, sparkles and rays only fade.
 */
import { memo } from 'react';

import { MOTION } from '@/themes/motion';

import { steadyClock, type Loop } from '../hero/motion';
import * as P from '../ported';

const star = (cycles: number, offset = 0): Loop => ({ shape: 'breathe', opacity: -0.6, cycles, offset });
const sparkle = (cycles: number, offset: number): Loop => ({ shape: 'breathe', opacity: -0.7, cycles, offset });
/** A whole round carries the clouds 480 units, 20 a second: the art repeats them that far apart. */
const clouds: Loop = { shape: 'ramp', dx: 480 };
/** The flags hang from a still string, so they only stir. */
const flags = (offset = 0): Loop => ({ shape: 'swing', dy: 1, cycles: 8, offset });

/** The keys are the mockups' `data-move` names. */
export const VALLEY_LOOPS: Readonly<Record<string, Loop>> = {
  starsA: star(9),
  starsB: star(6, 0.45),
  twinkle1: sparkle(8, 0.2),
  twinkle2: sparkle(6, 0.8),
  twinkle3: sparkle(9, 0.6),
  rays: { shape: 'breathe', opacity: -0.5, cycles: 8 },
  clouds,
  lowcloud: clouds,
  flagL: flags(),
  flagR: flags(0.5),
  lampA: { shape: 'breathe', opacity: -0.6, cycles: 7 },
  mist: { shape: 'swing', dx: 26, cycles: 2 },
  birds: { shape: 'swing', dx: 14, dy: 3, cycles: 3 },
};

export const { Clock: ValleyClock, Move: ValleyMove } = steadyClock(MOTION.valleyLoopMs, VALLEY_LOOPS);

/** The still art behind the scene. */
export const SafarBackdrop = memo(P.SafarCalmBackdropScene);
