/**
 * What moves in Filmy's night whatever the stage (#192): the stars, the sparkles and the water line. They
 * run on one clock of their own, which a stage change and the fail beat never restart
 * (design/source/FilmyLivingMotion). The moon never changes.
 */
import { createContext, useContext, type ReactNode } from 'react';

import { MOTION } from '@/themes/motion';

import { Moving, useStageLoop, type Loop, type StageClock } from '../hero/motion';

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

const SkyContext = createContext<StageClock | null>(null);

export function SkyClock({ running, children }: { running: boolean; children: ReactNode }) {
  const clock = useStageLoop('sky', MOTION.skyLoopMs, running, 0);
  return <SkyContext.Provider value={clock}>{children}</SkyContext.Provider>;
}

/** Moves one named part of the ported art, if it is one of the sky's. */
export function SkyMove({ name, children }: { name: string; children: ReactNode }) {
  const clock = useContext(SkyContext)!;
  const loop = SKY_LOOPS[name];
  if (!loop) return <>{children}</>;
  return (
    <Moving loop={loop} clock={clock}>
      {children}
    </Moving>
  );
}
