/** #113: a loading state only for a slow load, and then long enough not to flicker. */
import { act, renderHook } from '@testing-library/react-native';

import { useLoadingHold } from '../useLoadingHold';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));

async function hold() {
  const view = await renderHook((loading: boolean) => useLoadingHold(loading), { initialProps: true });
  return { shown: () => view.result.current, set: (loading: boolean) => view.rerender(loading), unmount: view.unmount };
}

it('shows nothing until 300 ms have passed', async () => {
  const h = await hold();
  expect(h.shown()).toBe(false);
  await wait(299);
  expect(h.shown()).toBe(false);
  await wait(2);
  expect(h.shown()).toBe(true);
});

it('never shows for a load done in time', async () => {
  const h = await hold();
  await wait(299);
  await h.set(false);
  expect(h.shown()).toBe(false);
  await wait(1000);
  expect(h.shown()).toBe(false);
});

it('stays 300 ms once shown, however soon the load is done', async () => {
  const h = await hold();
  await wait(300);
  await h.set(false);
  expect(h.shown()).toBe(true);
  await wait(299);
  expect(h.shown()).toBe(true);
  await wait(1);
  expect(h.shown()).toBe(false);
});

/** Past the wait and the stay; in two steps, as the stay starts once the state is shown. */
async function showAndStay() {
  await wait(300);
  await wait(300);
}

it('goes at once when the load ends after its stay', async () => {
  const h = await hold();
  await showAndStay();
  expect(h.shown()).toBe(true);
  await h.set(false);
  expect(h.shown()).toBe(false);
});

it('waits again for the next load', async () => {
  const h = await hold();
  await showAndStay();
  await h.set(false);
  await h.set(true);
  expect(h.shown()).toBe(false);
  await wait(299);
  expect(h.shown()).toBe(false);
  await wait(1);
  expect(h.shown()).toBe(true);
});

it.each([0, 300])('leaves no timer of its own behind when unmounted after %i ms', async (ms) => {
  const set = jest.spyOn(globalThis, 'setTimeout');
  const clear = jest.spyOn(globalThis, 'clearTimeout');
  const h = await hold();
  await wait(ms);
  // The wait at 0 ms, the stay at 300 ms.
  const own = set.mock.calls.flatMap(([, delay], i) => (delay === 300 ? [set.mock.results[i].value] : []));
  expect(own).toHaveLength(ms ? 2 : 1);
  await h.unmount();
  expect(clear).toHaveBeenCalledWith(own[own.length - 1]);
  jest.restoreAllMocks();
});
