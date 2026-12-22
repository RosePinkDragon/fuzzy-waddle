/**
 * What moves in Filmy's night whatever the stage (#192): the stars, the sparkles and the water line. They
 * run on one clock of their own, which a stage change and the fail beat never restart
 * (design/source/FilmyLivingMotion). The moon never changes.
 */
import { MOTION } from '@/themes/motion';

import { steadyClock, type Loop } from '../hero/motion';

/** A pixel sparkle, which fades and shrinks about its own middle. */
const sparkle = (cycles: number, offset: number, x: number, y: number): Loop => ({
  shape: 'breathe',
  opacity: -0.7,
  scale: -0.35,
  pivot: [x, y],
  cycles,
  offset,
});

/** The keys are the mockups' `data-move` names, in their art coordinates. */
export const SKY_LOOPS: Readonly<Record<string, Loop>> = {
  starsA: { shape: 'breathe', opacity: -0.6, cycles: 3 },
  starsB: { shape: 'breathe', opacity: -0.6, cycles: 5, offset: 0.45 },
  twinkle1: sparkle(4, 0.2, 206, 58),
  twinkle2: sparkle(5, 0.8, 346, 20),
  twinkle3: sparkle(3, 0.6, 250, 78),
  water: { shape: 'swing', dx: 8, cycles: 3 },
};

/** `SkyClock` runs the sky's clock and `SkyMove` moves the art's sky parts on it. */
export const { Clock: SkyClock, Move: SkyMove } = steadyClock(MOTION.skyLoopMs, SKY_LOOPS);
