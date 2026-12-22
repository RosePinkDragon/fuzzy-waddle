/**
 * Glue between a saved run (`lib/runController`) and the run route. Everything about the run
 * (words, bags, bests, the solved pause, saving, recovery) lives in the controller; this hook
 * wraps it with `useSyncExternalStore`, wires the app lifecycle, plays the wrong-guess and last-life
 * haptics and hands the screen the beat of the player's last action.
 *
 * The controller lives for the route's lifetime, so a StrictMode remount can't open (draw or
 * migrate) twice. A new one is made once a recovery notice has been shown, because a controller
 * that found bad data stays in `recoveryPending` for good.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import type { PowerUpSlot } from '@/game/powerUps';
import { canUse } from '@/game/powerUps';
import type { RunMode, RunScope } from '@/game/types';
import { exposeRunForTests, lastLifeHaptic, subscribeLifecycle, wrongHaptic } from '@/lib/device';
import { createRunController, markRecoveryShown, recoveryEntry, recoveryShown, type RunControllerOptions } from '@/lib/runController';

import { useBeat } from './useBeat';

const SLOTS: PowerUpSlot[] = [0, 1, 2, 3];

export function useRun(scope: RunScope, mode: RunMode, options: RunControllerOptions = {}) {
  const [controller, setController] = useState(() => createRunController(scope, mode, options));
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);

  // A controller that stopped for a recovery notice never leaves that phase. Once the notice has
  // been shown the slot can be opened (and replaced), which only a new controller does.
  if (snapshot.phase === 'recoveryPending' && recoveryShown(scope, mode)) {
    setController(createRunController(scope, mode, options));
  }

  // One effect for the lifecycle and the first open, so the lifecycle's starting state (an app that
  // is already hidden) is seen before the open arms any timer. Cleanup stops listening, then stops timers.
  useEffect(() => {
    const off = subscribeLifecycle({
      onLeave: () => controller.leave(),
      onReturn: () => void controller.return(),
    });
    void controller.start();
    return () => {
      off();
      controller.dispose();
    };
  }, [controller]);

  const { doc } = snapshot;
  const run = doc?.run ?? null;
  useEffect(() => {
    if (run) exposeRunForTests(run);
  }, [run]);

  const [beat, fireBeat] = useBeat();

  const press = useCallback(
    async (letter: string) => {
      const outcome = await controller.press(letter);
      if (!outcome) return;
      if (outcome.beat === 'lastLife') lastLifeHaptic();
      else if (outcome.result === 'wrong') wrongHaptic();
      fireBeat(outcome.beat);
    },
    [controller, fireBeat],
  );

  const usePower = useCallback(
    async (slot: PowerUpSlot) => {
      const outcome = await controller.usePower(slot);
      fireBeat(outcome?.beat ?? null);
    },
    [controller, fireBeat],
  );

  const keepPlaying = useCallback(() => controller.keepPlaying(), [controller]);
  const restart = useCallback(() => controller.restart(), [controller]);
  const dismissNotice = useCallback(() => controller.dismissNotice(), [controller]);

  /** The recovery notice has been shown: mark it seen and open the slot (the next run) with a new controller. */
  const acknowledgeRecovery = useCallback(() => {
    markRecoveryShown(scope, mode);
    setController(createRunController(scope, mode, options));
  }, [scope, mode, options]);

  const powerEnabled = SLOTS.map((s) => !!run && canUse(run, s, doc?.rules.clues));

  return {
    phase: snapshot.phase,
    doc,
    run,
    /** The best for this slot (already settled when a run ends). */
    best: doc?.best ?? null,
    /** False when the run only exists in memory. */
    saved: snapshot.saved,
    /** Set when opening replaced the saved word; cleared by `dismissNotice`. */
    notice: snapshot.notice,
    /** True when this run beat the best it started with. */
    isNewBest: snapshot.isNewBest,
    /** The last beat a player action earned; null until one does. */
    beat,
    press,
    usePower,
    powerEnabled,
    keepPlaying,
    restart,
    dismissNotice,
    /** While `phase` is `recoveryPending`: what was lost (its surviving best), for the notice sheet. */
    recovery: snapshot.phase === 'recoveryPending' ? recoveryEntry(scope, mode) : null,
    acknowledgeRecovery,
  };
}
