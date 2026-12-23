import { useEffect, useState } from 'react';

import { flopDelayMs } from '@/game/config';
import type { CategoryId } from '@/game/types';
import { reducedMotion } from '@/lib/reducedMotion';

/**
 * True once `over` has been true for the category's hold (`flopDelayMs`); false again as soon as `over` is.
 * Reduce motion is read as the hold starts: a change during it, or after, must not start it again.
 */
export function useFlopDelay(over: boolean, category: CategoryId): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!over) return;
    const t = setTimeout(() => setReady(true), flopDelayMs(category, reducedMotion.get()));
    return () => {
      clearTimeout(t);
      setReady(false);
    };
  }, [over, category]);
  return ready;
}
