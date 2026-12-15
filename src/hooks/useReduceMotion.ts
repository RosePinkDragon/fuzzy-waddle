import { useSyncExternalStore } from 'react';

import { reducedMotion, type ReducedMotionSource } from '@/lib/reducedMotion';

/**
 * True while the player's reduce-motion setting is on, and it follows the setting live (#112).
 *
 * Deliberately not named `useReducedMotion`, so an auto-import can't pull in Reanimated's hook, which reads
 * the setting once at start-up and never updates.
 */
export function useReduceMotion(source: ReducedMotionSource = reducedMotion): boolean {
  return useSyncExternalStore(source.subscribe, source.get, source.get);
}
