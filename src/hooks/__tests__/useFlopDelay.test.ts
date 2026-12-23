/** #211: the hold on a lost word is set per category, and nothing outlives it. */
import { act, renderHook } from '@testing-library/react-native';

import { CATEGORY_IDS } from '@/game/__tests__/helpers';
import type { CategoryId } from '@/game/types';

import { useFlopDelay } from '../useFlopDelay';

let mockReduced = false;
jest.mock('@/lib/reducedMotion', () => ({
  reducedMotion: { get: () => mockReduced, subscribe: () => () => {} },
}));

const mount = async (category: CategoryId, over = true) =>
  renderHook((p: { over: boolean; category: CategoryId }) => useFlopDelay(p.over, p.category), {
    initialProps: { over, category },
  });
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));

beforeEach(() => {
  mockReduced = false;
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('useFlopDelay', () => {
  // Safar's fall (#215), Tyohar's blast (#225) and Khana's (#249) are longer, and Cricket's and Filmy's losses (#239).
  const HOLDS: Partial<Record<CategoryId, number>> = { safar: 2000, tyohar: 2000, khana: 2000, cricket: 1200, filmy: 1200 };
  it.each(CATEGORY_IDS.map((c) => [c, HOLDS[c] ?? 900] as const))('holds %s for %i ms', async (category, ms) => {
    const hook = await mount(category);
    await wait(ms - 1);
    expect(hook.result.current).toBe(false);
    await wait(1);
    expect(hook.result.current).toBe(true);
  });

  it('holds each category for its own time', async () => {
    const safar = await mount('safar');
    const filmy = await mount('filmy');
    await wait(1200);
    expect(filmy.result.current).toBe(true);
    await wait(799);
    expect(safar.result.current).toBe(false);
    await wait(1);
    expect(safar.result.current).toBe(true);
  });

  it.each([
    ['safar', 1200],
    ['tyohar', 1200],
    ['cricket', 900],
    ['filmy', 900],
    ['khana', 900],
  ] as const)('holds %s for %i ms under reduce motion, no longer than before it was slowed (#236, #239)', async (category, ms) => {
    mockReduced = true;
    const hook = await mount(category);
    await wait(ms - 1);
    expect(hook.result.current).toBe(false);
    await wait(1);
    expect(hook.result.current).toBe(true);
  });

  it('never starts the hold again as reduce motion changes, so the result does not blink', async () => {
    const hook = await mount('safar');
    await wait(2000);
    mockReduced = true;
    await hook.rerender({ over: true, category: 'safar' });
    expect(hook.result.current).toBe(true);
  });

  it('clears the timer on a restart, and holds in full the next time', async () => {
    const hook = await mount('filmy');
    await wait(500);
    await hook.rerender({ over: false, category: 'filmy' });
    await wait(1200);
    expect(hook.result.current).toBe(false);
    await hook.rerender({ over: true, category: 'filmy' });
    await wait(1199);
    expect(hook.result.current).toBe(false);
    await wait(1);
    expect(hook.result.current).toBe(true);
    await hook.rerender({ over: false, category: 'filmy' });
    expect(hook.result.current).toBe(false);
  });

  it('clears the timer when the screen goes away', async () => {
    const set = jest.spyOn(global, 'setTimeout');
    const clear = jest.spyOn(global, 'clearTimeout');
    const hook = await mount('safar');
    const holds = set.mock.results.filter((_, i) => set.mock.calls[i][1] === 2000);
    expect(holds).toHaveLength(1);
    expect(clear).not.toHaveBeenCalledWith(holds[0].value);
    await hook.unmount();
    expect(clear).toHaveBeenCalledWith(holds[0].value);
    jest.restoreAllMocks();
  });
});
