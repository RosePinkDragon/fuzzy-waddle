/**
 * Filmy's fail beat (#189): the frames of design/source/FilmyFailBeat for the frame player. He slips, falls
 * and splashes, the crocodile grins, and his scarf floats. It ends inside `failBeatMs`, before the flop
 * screen. A run that was already lost shows the last frame still.
 */
import { FAIL_BEAT, MOTION } from '@/themes/motion';

import { framesOf, useFrames, type FrameBeat } from '../hero/frames';
import * as P from '../ported';
import { SkyMove } from './FilmySky';

type Frame = (typeof FAIL_BEAT)[number]['frame'];
type Slot = 'crocodile' | 'effects' | 'hero';

export const FAIL_FRAMES = framesOf<Frame>(FAIL_BEAT);

const FAIL: FrameBeat<Frame, Slot> = {
  id: 'filmy-fail',
  frames: FAIL_FRAMES,
  art: {
    // The slip and the fall keep the last life's reared crocodile.
    slip: { crocodile: P.FilmyLastLifeCrocodileScene, effects: P.FilmyFailSlipEffectsScene, hero: P.FilmyFailSlipHeroScene },
    fall: { crocodile: P.FilmyLastLifeCrocodileScene, effects: P.FilmyFailFallEffectsScene, hero: P.FilmyFailFallHeroScene },
    splash: { crocodile: P.FilmyFailSplashCrocodileScene, effects: P.FilmyFailSplashEffectsScene },
    gulp: { crocodile: P.FilmyFailGulpCrocodileScene, effects: P.FilmyFailGulpEffectsScene },
    gone: { crocodile: P.FilmyFailGoneCrocodileScene, effects: P.FilmyFailGoneEffectsScene },
  },
  // Each falling frame's hero keeps falling through it.
  drift: { slip: [-6, 0], fall: [-12, 30] },
  ms: MOTION.failBeatMs,
  holdMs: MOTION.failHoldReducedMs,
  Move: SkyMove,
};

export function FilmyFail({ animate, reduced }: { animate: boolean; reduced: boolean }) {
  const slot = useFrames(FAIL, animate, reduced);
  return (
    <>
      <P.FilmyLastLifeSkyScene />
      <P.FilmyBackdropScene Move={SkyMove} />
      {slot('crocodile')}
      <P.FilmyCalmCliffScene />
      {slot('effects')}
      {slot('hero')}
    </>
  );
}
