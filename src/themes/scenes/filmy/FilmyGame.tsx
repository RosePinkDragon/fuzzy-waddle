/**
 * The Filmy game scene by danger stage (#188): the still backdrop and cliff, with each stage's sky,
 * crocodile, effects and hero from the ported mockups. A stage change crossfades those parts.
 */
import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import { G } from 'react-native-svg';

import { timing } from '@/components/motion';
import type { DangerStage } from '@/game/danger';
import { MOTION } from '@/themes/motion';

import type { SceneProps } from '../../types';
import * as P from '../ported';

type Slot = 'sky' | 'crocodile' | 'effects' | 'hero';
/** `out` has no still of its own yet: it holds the last-life one (the fail beat is #189). */
type Drawn = Exclude<DangerStage, 'out'>;

const STILLS: Record<Drawn, Partial<Record<Slot, ComponentType>> & { label: string }> = {
  calm: {
    sky: P.FilmyCalmSkyScene,
    crocodile: P.FilmyCalmCrocodileScene,
    hero: P.FilmyCalmHeroScene,
    label: P.FilmyCalmSceneLabel,
  },
  uneasy: {
    sky: P.FilmyUneasySkyScene,
    crocodile: P.FilmyUneasyCrocodileScene,
    effects: P.FilmyUneasyEffectsScene,
    hero: P.FilmyUneasyHeroScene,
    label: P.FilmyUneasySceneLabel,
  },
  danger: {
    sky: P.FilmyDangerSkyScene,
    crocodile: P.FilmyDangerCrocodileScene,
    effects: P.FilmyDangerEffectsScene,
    hero: P.FilmyDangerHeroScene,
    label: P.FilmyDangerSceneLabel,
  },
  lastLife: {
    sky: P.FilmyLastLifeSkyScene,
    crocodile: P.FilmyLastLifeCrocodileScene,
    effects: P.FilmyLastLifeEffectsScene,
    hero: P.FilmyLastLifeHeroScene,
    label: P.FilmyLastLifeSceneLabel,
  },
};

const drawn = (stage: DangerStage): Drawn => (stage === 'out' ? 'lastLife' : stage);

/** What the scene is called to screen readers at each stage. */
export const filmyGameLabel = (stage: DangerStage): string => STILLS[drawn(stage)].label;

const AnimatedG = Animated.createAnimatedComponent(G);

/** The still being faded out: null when `shown` is drawn alone, as it is after any snap. */
function useOutgoing(shown: Drawn, animate: boolean): Drawn | null {
  const [fade, setFade] = useState<{ shown: Drawn; from: Drawn | null }>({ shown, from: null });
  if (fade.shown !== shown) setFade({ shown, from: animate ? fade.shown : null });

  useEffect(() => {
    if (!fade.from) return;
    const done = setTimeout(() => setFade({ shown: fade.shown, from: null }), MOTION.reducedFadeMs);
    return () => clearTimeout(done);
  }, [fade]);

  return fade.from;
}

interface LayerProps {
  visible: boolean;
  /** A crossfade is running; otherwise the layer is set at once. */
  fading: boolean;
  testID: string;
  children: ReactNode;
}

/** One stage's part. It only ever animates its opacity. */
function Layer({ visible, fading, testID, children }: LayerProps) {
  const opacity = useSharedValue(visible && fading ? 0 : 1);
  useEffect(() => {
    const to = visible ? 1 : 0;
    opacity.set(fading ? withTiming(to, timing(MOTION.reducedFadeMs)) : to);
  }, [visible, fading, opacity]);
  const animatedProps = useAnimatedProps(() => ({ opacity: opacity.get() }));

  return (
    <AnimatedG animatedProps={animatedProps} testID={testID}>
      {children}
    </AnimatedG>
  );
}

export function FilmyGame({ stage, animate }: SceneProps) {
  const shown = drawn(stage);
  const from = useOutgoing(shown, animate);

  // Keyed by stage, so the incoming layer stays mounted when it later becomes the outgoing one.
  const slot = (name: Slot) =>
    (from ? [from, shown] : [shown]).map((s) => {
      const Part = STILLS[s][name];
      return Part ? (
        <Layer key={s} visible={s === shown} fading={from !== null} testID={`filmy-${name}-${s}`}>
          <Part />
        </Layer>
      ) : null;
    });

  return (
    <>
      {slot('sky')}
      <P.FilmyBackdropScene />
      {slot('crocodile')}
      <P.FilmyCalmCliffScene />
      {slot('effects')}
      {slot('hero')}
    </>
  );
}
