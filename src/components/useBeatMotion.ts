/**
 * The shared cues for lives (#116): the web zoom on the last life and the lives sign's fade on relief.
 * Phones get a buzz from the run hooks, and the fail beat belongs to the scene art (#117).
 */
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { cancelAnimation, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import type { Beat } from '@/hooks/useBeat';
import { LAST_LIFE_PULSE, MOTION, RELIEF_FADE_FROM } from '@/themes/motion';

import { timing } from './motion';

/**
 * Animated styles for the scene region and the lives sign. A beat plays once, when its `n` changes: one
 * that was already there when the screen mounted is old news and stays still. Neither style blocks touches.
 * While `unzoomed`, a zoom still playing is stopped at once and the scene is its own size (#215).
 */
export function useBeatMotion(beat: Beat | null, reduced: boolean, unzoomed = false) {
  const scale = useSharedValue(1);
  const signOpacity = useSharedValue(1);
  const played = useRef(beat?.n);

  useEffect(() => {
    if (!beat || beat.n === played.current) return;
    played.current = beat.n;
    if (beat.kind === 'lastLife' && Platform.OS === 'web' && !reduced) {
      const steps = LAST_LIFE_PULSE.map((s) => withTiming(s.scale, timing(MOTION.pulseMs * s.share)));
      scale.set(withSequence(...steps));
    }
    if (beat.kind === 'relief') {
      signOpacity.set(RELIEF_FADE_FROM);
      signOpacity.set(withTiming(1, timing(reduced ? MOTION.reducedFadeMs : MOTION.reliefMs)));
    }
  }, [beat, reduced, scale, signOpacity]);

  useEffect(() => {
    if (!unzoomed) return;
    cancelAnimation(scale);
    scale.set(1);
  }, [unzoomed, scale]);

  const sceneStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const signStyle = useAnimatedStyle(() => ({ opacity: signOpacity.get() }));
  return { sceneStyle, signStyle };
}

/**
 * Whether scene art may animate a stage change: false when the screen mounts and on a new word, so a
 * resumed run shows its stage without replaying the climb, then true once lives have moved on this word.
 */
export function useSceneAnimate(wordKey: string, lives: number): boolean {
  const [seen, setSeen] = useState({ wordKey, lives, moved: false });
  if (seen.wordKey !== wordKey) setSeen({ wordKey, lives, moved: false });
  else if (seen.lives !== lives) setSeen({ wordKey, lives, moved: true });
  return seen.wordKey === wordKey && (seen.moved || seen.lives !== lives);
}
