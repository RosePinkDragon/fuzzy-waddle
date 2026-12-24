import { useEffect, useState } from 'react';

import { MOTION } from '@/themes/motion';

/**
 * Whether to show a loading state for something that is `loading` (#113): only once it has taken
 * `loadingDelayMs`, and then for at least `loadingHoldMs`, even if it is done sooner. Display only.
 */
export function useLoadingHold(loading: boolean): boolean {
  // `held`: shown, and its minimum stay still running. `stayed`: shown for long enough.
  const [state, setState] = useState<'off' | 'held' | 'stayed'>('off');

  useEffect(() => {
    if (!loading) return;
    const t = setTimeout(() => setState((s) => (s === 'off' ? 'held' : s)), MOTION.loadingDelayMs);
    return () => clearTimeout(t);
  }, [loading]);

  useEffect(() => {
    if (state !== 'held') return;
    const t = setTimeout(() => setState('stayed'), MOTION.loadingHoldMs);
    return () => clearTimeout(t);
  }, [state]);

  // Done with it: the next load starts its wait afresh.
  if (state === 'stayed' && !loading) setState('off');

  return state === 'held' || (state === 'stayed' && loading);
}
