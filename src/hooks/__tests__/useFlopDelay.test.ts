/** #211: the hold on a lost word is set per category, and nothing outlives it. */
import { act, renderHook } from '@testing-library/react-native';

import { FLOP_DELAY_BY_CATEGORY } from '@/game/config';
import { CATEGORY_IDS } from '@/game/__tests__/helpers';
import type { CategoryId } from '@/game/types';

import { useFlopDelay } from '../useFlopDelay';

const mount = async (category: CategoryId, over = true) =>
  renderHook((p: { over: boolean; category: CategoryId }) => useFlopDelay(p.over, p.category), {
    initialProps: { over, category },
  });
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  delete FLOP_DELAY_BY_CATEGORY.safar;
  jest.useRealTimers();
});

describe('useFlopDelay', () => {
  it.each(CATEGORY_IDS)('holds 900 ms for %s', async (category) => {
    const hook = await mount(category);
    await wait(899);
    expect(hook.result.current).toBe(false);
    await wait(1);
    expect(hook.result.current).toBe(true);
  });

  it('holds a listed category for its own time, and the others as before', async () => {
    FLOP_DELAY_BY_CATEGORY.safar = 1200;
    const safar = await mount('safar');
    const filmy = await mount('filmy');
    await wait(900);
    expect(filmy.result.current).toBe(true);
    await wait(299);
    expect(safar.result.current).toBe(false);
    await wait(1);
    expect(safar.result.current).toBe(true);
  });

  it('clears the timer on a restart, and holds in full the next time', async () => {
    const hook = await mount('filmy');
    await wait(500);
    await hook.rerender({ over: false, category: 'filmy' });
    await wait(900);
    expect(hook.result.current).toBe(false);
    await hook.rerender({ over: true, category: 'filmy' });
    await wait(899);
    expect(hook.result.current).toBe(false);
    await wait(1);
    expect(hook.result.current).toBe(true);
    await hook.rerender({ over: false, category: 'filmy' });
    expect(hook.result.current).toBe(false);
  });

  it('clears the timer when the screen goes away', async () => {
    const set = jest.spyOn(global, 'setTimeout');
    const clear = jest.spyOn(global, 'clearTimeout');
    FLOP_DELAY_BY_CATEGORY.safar = 1200;
    const hook = await mount('safar');
    const holds = set.mock.results.filter((_, i) => set.mock.calls[i][1] === 1200);
    expect(holds).toHaveLength(1);
    expect(clear).not.toHaveBeenCalledWith(holds[0].value);
    await hook.unmount();
    expect(clear).toHaveBeenCalledWith(holds[0].value);
    jest.restoreAllMocks();
  });
});
