/**
 * Tyohar's mohalla (#223): the still sky and street, drawn on its own `Svg` behind the scene, and what moves in
 * it under every stage: stars, windows, the door, the bulbs, the kandeel and the diya flames. They run on one
 * clock of their own, which a stage change never restarts (design/source/TyoharStageMotion). Nothing here
 * changes size.
 */
import { memo, useEffect, type ReactNode } from 'react';
import { useSharedValue, withTiming } from 'react-native-reanimated';

import { timing } from '@/components/motion';
import { MOTION } from '@/themes/motion';

import { Moving, steadyClock, type Loop, type StageClock } from '../hero/motion';
import * as P from '../ported';

const glow = (by: number, cycles: number, offset = 0): Loop => ({ shape: 'breathe', opacity: -by, cycles, offset });
const bulbs = (offset: number): Loop => glow(0.65, 10, offset);

/** The keys are the mockups' `data-move` names. */
export const MOHALLA_LOOPS: Readonly<Record<string, Loop>> = {
  starsA: glow(0.6, 6),
  starsB: glow(0.6, 8, 0.45),
  twinkle1: glow(0.7, 7, 0.2),
  twinkle2: glow(0.7, 5, 0.8),
  lampA: glow(0.35, 5),
  lampB: glow(0.35, 3, 0.5),
  bulbA: bulbs(0),
  bulbB: bulbs(0.333),
  bulbC: bulbs(0.667),
  door: glow(0.15, 3),
  kandeel: { shape: 'swing', rotate: 5, pivot: [164, 97], cycles: 5 },
  wisp: { shape: 'breathe', dy: -3, opacity: -0.4, cycles: 8 },
};

const flame = (cycles: number, offset: number): Loop => ({ shape: 'swing', rotate: 7, cycles, offset });
/** The diya flames, `flame0` to `flame2` in the mockups. Each sways about its own foot. */
export const FLAME_LOOPS: readonly Loop[] = [flame(7, 0), flame(9, 0.3), flame(10, 0.6)];

export const mohalla = steadyClock(MOTION.mohallaLoopMs, MOHALLA_LOOPS);

/** The still art behind the scene. */
export const TyoharBackdrop = memo(P.TyoharCalmBackdropScene);

interface FadingProps {
  shown: boolean;
  /** It is coming or going now: fade over `ms`. Otherwise it is set at once. */
  fading: boolean;
  ms: number;
  clock: StageClock;
  loop?: Loop;
  testID?: string;
  children: ReactNode;
}

/** A live part that fades in or out as the lives change. */
export function Fading({ shown, fading, ms, clock, loop, testID, children }: FadingProps) {
  const presence = useSharedValue(shown && fading ? 0 : 1);
  useEffect(() => {
    const to = shown ? 1 : 0;
    presence.set(fading ? withTiming(to, timing(ms)) : to);
  }, [shown, fading, ms, presence]);
  return (
    <Moving loop={loop} clock={clock} presence={presence} fade testID={testID}>
      {children}
    </Moving>
  );
}
