/** #205: what counts as an Undo or a solve on screen, and what is no news. */
import { act, renderHook } from '@testing-library/react-native';

import type { SceneFacts } from '@/game/chase';
import { MOTION } from '@/themes/motion';

import { useSceneMoment } from '../useSceneMoment';

const facts: SceneFacts = { openTiles: 2, totalTiles: 6, livesLost: 3, maxLives: 7, solved: false };
const solved: SceneFacts = { ...facts, openTiles: 6, solved: true };

const mount = async (given: SceneFacts = facts) =>
  renderHook((p: { wordKey: string; facts: SceneFacts }) => useSceneMoment(p.wordKey, p.facts), {
    initialProps: { wordKey: '1:a', facts: given },
  });
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('useSceneMoment', () => {
  it('has no news for a word as it comes up, lost lives or solved as it may be', async () => {
    const resumed = await mount(solved);
    expect(resumed.result.current).toEqual({ undos: 0, undone: false });
  });

  it('counts each life won back on the word, and holds it as news for the hold', async () => {
    const hook = await mount();
    await hook.rerender({ wordKey: '1:a', facts: { ...facts, livesLost: 2 } });
    expect(hook.result.current).toMatchObject({ undos: 1, undone: true });
    await wait(MOTION.undoHoldMs - 1);
    expect(hook.result.current.undone).toBe(true);
    // A second Undo plays again and starts the hold again.
    await hook.rerender({ wordKey: '1:a', facts: { ...facts, livesLost: 1 } });
    expect(hook.result.current).toMatchObject({ undos: 2, undone: true });
    await wait(MOTION.undoHoldMs - 1);
    expect(hook.result.current.undone).toBe(true);
    await wait(1);
    expect(hook.result.current).toMatchObject({ undos: 2, undone: false });
    expect(MOTION.undoHoldMs).toBe(1200);
  });

  it.each([
    ['wrong guess', { livesLost: 3 }],
    ['right guess or reveal', { livesLost: 2, openTiles: 3 }],
  ])('drops the news on the next %s', async (_, change) => {
    const hook = await mount();
    await hook.rerender({ wordKey: '1:a', facts: { ...facts, livesLost: 2 } });
    await hook.rerender({ wordKey: '1:a', facts: { ...facts, ...change } });
    expect(hook.result.current).toMatchObject({ undos: 1, undone: false });
  });

  it('keeps the news through a render that counts nothing', async () => {
    const hook = await mount();
    await hook.rerender({ wordKey: '1:a', facts: { ...facts, livesLost: 2 } });
    await hook.rerender({ wordKey: '1:a', facts: { ...facts, livesLost: 2 } });
    expect(hook.result.current.undone).toBe(true);
  });

  it('keeps the counts from just before a solve, with no wrong guess needed', async () => {
    const flawless = { ...facts, livesLost: 0, openTiles: 0 };
    const hook = await mount(flawless);
    await hook.rerender({ wordKey: '1:a', facts: { ...flawless, openTiles: 6, solved: true } });
    expect(hook.result.current.solvedFrom).toEqual(flawless);
    expect(hook.result.current.undos).toBe(0);
    await hook.rerender({ wordKey: '1:a', facts: { ...flawless, openTiles: 6, solved: true } });
    expect(hook.result.current.solvedFrom).toEqual(flawless);
  });

  it('takes a new word, with lives won back or refilled, as no news', async () => {
    const hook = await mount();
    await hook.rerender({ wordKey: '1:a', facts: { ...facts, livesLost: 2 } });
    await hook.rerender({ wordKey: '2:b', facts: { ...facts, livesLost: 0, openTiles: 0 } });
    expect(hook.result.current).toEqual({ undos: 0, undone: false });
    await hook.rerender({ wordKey: '2:b', facts: { ...facts, livesLost: 0, openTiles: 6, solved: true } });
    await hook.rerender({ wordKey: '3:c', facts: { ...facts, livesLost: 0 } });
    expect(hook.result.current).toEqual({ undos: 0, undone: false });
  });
});
