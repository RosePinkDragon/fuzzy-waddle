import { FadeIn, ReduceMotion, ZoomIn } from 'react-native-reanimated';

import { MOTION } from '@/themes/motion';

/**
 * Entering animations (#112). Each picks its normal or reduced form from the app's own reduce-motion
 * setting (`useReduceMotion`), and tells Reanimated not to apply its own setting on top
 * (`ReduceMotion.Never`): Reanimated reads the system setting once at start-up, so it can't follow a
 * later change.
 *
 * Built once at module scope. Reanimated's builder methods change the object in place, so never chain
 * another call on one of these.
 */
const TILE_POP = ZoomIn.duration(MOTION.tilePopMs).reduceMotion(ReduceMotion.Never);
const STAMP_DROP = ZoomIn.duration(MOTION.stampDropMs).reduceMotion(ReduceMotion.Never);
const REDUCED_FADE = FadeIn.duration(MOTION.reducedFadeMs).reduceMotion(ReduceMotion.Never);

/** A revealed tile: a pop, or a short fade under reduce motion. The end state is the same. */
export function tileEntering(reduced: boolean) {
  return reduced ? REDUCED_FADE : TILE_POP;
}

/** A win or flop stamp: a drop, or a short fade under reduce motion. The end state is the same. */
export function stampEntering(reduced: boolean) {
  return reduced ? REDUCED_FADE : STAMP_DROP;
}

const LOADING_FADE = FadeIn.duration(MOTION.loadingFadeMs).reduceMotion(ReduceMotion.Never);

/** A slow load's loading state: the same short fade with reduce motion on or off. */
export function loadingEntering() {
  return LOADING_FADE;
}

/** Options for a later `withTiming(value, timing(ms))`, with Reanimated's own reduce-motion setting off. */
export function timing(ms: number) {
  return { duration: ms, reduceMotion: ReduceMotion.Never };
}
