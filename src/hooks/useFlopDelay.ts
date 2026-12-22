import { useEffect, useState } from 'react';

import { flopDelayMs } from '@/game/config';
import type { CategoryId } from '@/game/types';

/** True once `over` has been true for the category's hold (`flopDelayMs`); false again as soon as `over` is. */
export function useFlopDelay(over: boolean, category: CategoryId): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!over) return;
    const t = setTimeout(() => setReady(true), flopDelayMs(category));
    return () => {
      clearTimeout(t);
      setReady(false);
    };
  }, [over, category]);
  return ready;
}
