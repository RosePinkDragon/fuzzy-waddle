/**
 * Cricket's ground (#203): the stadium, which never moves and is drawn on its own `Svg` behind the scene, and
 * what moves in it under every stage: stars, sparkles, two groups of fans, camera flashes and flags. They run on
 * one clock of their own, which a stage change never restarts (design/source/CricketStageMotion).
 */
import { memo } from 'react';

import { MOTION } from '@/themes/motion';

import { steadyClock, type Loop } from '../hero/motion';
import * as P from '../ported';

const stars = (cycles: number, offset = 0): Loop => ({ shape: 'breathe', opacity: -0.6, cycles, offset });

/** A pixel sparkle, which fades and shrinks about its own middle. */
const sparkle = (cycles: number, offset: number, x: number, y: number): Loop => ({
  shape: 'breathe',
  opacity: -0.7,
  scale: -0.35,
  pivot: [x, y],
  cycles,
  offset,
});

const fans = (cycles: number, offset = 0): Loop => ({ shape: 'breathe', dy: -2.5, cycles, offset });
const flash = (cycles: number, offset = 0): Loop => ({ shape: 'breathe', opacity: -0.9, cycles, offset });
/** A flag sways from where it meets its pole. */
const flag = (x: number, offset = 0): Loop => ({ shape: 'swing', rotate: 6, pivot: [x, 78], cycles: 3, offset });

/** The keys are the mockups' `data-move` names, in their art coordinates. */
export const GROUND_LOOPS: Readonly<Record<string, Loop>> = {
  starsA: stars(3),
  starsB: stars(5, 0.45),
  twinkle1: sparkle(4, 0.2, 65, 30),
  twinkle2: sparkle(5, 0.8, 304, 30),
  twinkle3: sparkle(3, 0.6, 144, 62),
  crowdA: fans(4),
  crowdB: fans(3, 0.5),
  flash1: flash(3),
  flash2: flash(2, 0.35),
  flash3: flash(2, 0.7),
  flagL: flag(58),
  flagR: flag(306, 0.5),
};

export const { Clock: GroundClock, Move: GroundMove } = steadyClock(MOTION.skyLoopMs, GROUND_LOOPS);

/** The still art behind the scene. */
export const CricketStadium = memo(P.CricketCalmStadiumScene);
