import { useCallback, useState } from 'react';

import type { LivesBeat } from '@/game/danger';

/** One beat to play. `n` goes up each time, so the same kind can play again. */
export interface Beat {
  kind: LivesBeat;
  n: number;
}

/** The latest beat from the player's actions, and how to add one (null adds nothing). */
export function useBeat() {
  const [beat, setBeat] = useState<Beat | null>(null);
  const fire = useCallback((kind: LivesBeat | null) => {
    if (kind) setBeat((last) => ({ kind, n: (last?.n ?? 0) + 1 }));
  }, []);
  return [beat, fire] as const;
}
