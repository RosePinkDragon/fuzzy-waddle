/**
 * #258: views that change inside one route. The old one is held under the new one until that is in place, and
 * the frames between are sampled by running the animation on the JS driver.
 */
import { act, render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { TransitionLayers, useViewLeaving, ViewTransition } from '../transition';

let mockReduced = false;
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduced }));

const RED = '#200000';
const BLUE = '#000020';

const mounts: string[] = [];
function View_({ name, color, text = name }: { name: string; color: string; text?: string }) {
  const leaving = useViewLeaving();
  useEffect(() => void mounts.push(name), [name]);
  return (
    <TransitionLayers color={color} testID={name}>
      <Text>{`${text}${leaving ? ' leaving' : ''}`}</Text>
    </TransitionLayers>
  );
}

const at = (view: string | null, { color = RED, apart = false, text = view ?? 'bare' } = {}) => (
  <ViewTransition view={view} color={color} apart={apart}>
    <View_ key={view} name={view ?? 'bare'} color={color} text={text} />
  </ViewTransition>
);

const hidden = { includeHiddenElements: true };
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));

type Layer = { props: { style: never } };
/** The content opacity and background opacity of a view's two layers, as drawn now. */
function drawn(name: string) {
  const [bg, content] = screen.getByTestId(name, hidden).children as unknown as Layer[];
  return {
    bg: (StyleSheet.flatten(bg.props.style) as { opacity: number }).opacity,
    opacity: (StyleSheet.flatten(content.props.style) as { opacity: number }).opacity,
  };
}

/** Both views' content, frame by frame, until the old one is gone. */
async function frames(from: string, to: string) {
  const seen: { old: number; new: number; newBg: number }[] = [];
  for (let t = 0; t < 400 && screen.queryByTestId(from, hidden); t += 16) {
    const next = drawn(to);
    seen.push({ old: drawn(from).opacity, new: next.opacity, newBg: next.bg });
    await wait(16);
  }
  return seen;
}

const os = Platform.OS;
beforeEach(() => {
  // The JS driver, so each frame reaches the drawn style.
  Platform.OS = 'web';
  mockReduced = false;
  mounts.length = 0;
  jest.useFakeTimers();
});
afterEach(() => {
  Platform.OS = os;
  jest.useRealTimers();
});

it('keeps the view left, as it was, hidden and deaf, under the new one until that is in place', async () => {
  const view = await render(at('game'));
  await view.rerender(at('milestone'));
  // Not found without asking for hidden elements; the new one is, and takes taps at once.
  expect(screen.queryByText('game leaving')).toBeNull();
  expect(screen.getByText('milestone')).toBeTruthy();
  const [old, next] = [screen.getByTestId('view-leaving', hidden), screen.getByTestId('view-current')];
  expect(StyleSheet.flatten(old.props.style)).toMatchObject({ pointerEvents: 'none' });
  expect(StyleSheet.flatten(next.props.style)).toMatchObject({ pointerEvents: 'auto' });
  expect(screen.getByText('game leaving', hidden)).toBeTruthy();
  expect(drawn('milestone').opacity).toBe(0);
  expect(drawn('game').opacity).toBe(1);

  await wait(264);
  expect(screen.queryByTestId('game', hidden)).toBeTruthy();
  await wait(48);
  expect(screen.queryByTestId('game', hidden)).toBeNull();
  expect(drawn('milestone')).toEqual({ opacity: 1, bg: 1 });
  // The view left was never mounted again, so nothing in it could replay.
  expect(mounts).toEqual(['game', 'milestone']);
});

// A focused button on the view left would still take Enter. `inert` is set straight on the node, so it is
// caught on the way in.
it('makes the view left inert on web, and only that one', async () => {
  const made: string[] = [];
  Object.defineProperty(View.prototype, 'inert', {
    configurable: true,
    set(this: { props: { testID: string } }) {
      made.push(this.props.testID);
    },
  });
  const view = await render(at('game'));
  expect(made).toEqual([]);
  await view.rerender(at('milestone'));
  delete (View.prototype as { inert?: unknown }).inert;
  expect(made).toEqual(['view-leaving']);
});

it('draws the view left with what it last had, not with what the new one is given', async () => {
  const view = await render(at('game', { text: 'seven lives' }));
  await view.rerender(at('flop', { text: 'run over' }));
  await view.rerender(at('flop', { text: 'run over, shared' }));
  expect(screen.getByText('seven lives leaving', hidden)).toBeTruthy();
  expect(screen.getByText('run over, shared')).toBeTruthy();
});

it('does not move a view that stays, or to and from a bare placeholder', async () => {
  const view = await render(at(null));
  await view.rerender(at('game'));
  expect(screen.queryByTestId('view-leaving', hidden)).toBeNull();
  await view.rerender(at('game', { text: 'next word' }));
  expect(screen.queryByTestId('view-leaving', hidden)).toBeNull();
  await view.rerender(at(null));
  expect(screen.queryByTestId('view-leaving', hidden)).toBeNull();
});

it('lets the two contents cross within one colour', async () => {
  const view = await render(at('game'));
  await view.rerender(at('milestone'));
  const seen = await frames('game', 'milestone');
  expect(seen.some((f) => f.old > 0.1 && f.new > 0.1)).toBe(true);
});

it.each([
  ['a result that must not show twice', RED, true],
  ['another colour', BLUE, false],
] as const)('never shows the two contents at once for %s', async (_, color, apart) => {
  const view = await render(at('game'));
  await view.rerender(at('flop', { color, apart }));
  const seen = await frames('game', 'flop');
  expect(seen.length).toBeGreaterThan(10);
  expect(seen.filter((f) => f.old > 0 && f.new > 0)).toEqual([]);
  // Both were seen, the old one going and the new one coming.
  expect(seen.some((f) => f.old > 0.1 && f.old < 0.9)).toBe(true);
  expect(seen.some((f) => f.new > 0.1 && f.new < 0.9)).toBe(true);
  // The new background is there, over the old view, only once that has faded.
  if (color === BLUE) expect(seen.filter((f) => f.newBg === 1 && f.old > 0.05)).toEqual([]);
  expect(seen.every((f) => f.newBg === 0 || f.newBg === 1)).toBe(true);
});

it('drops the oldest view when a second move starts before the first ends', async () => {
  const view = await render(at('game'));
  await view.rerender(at('milestone'));
  await wait(96);
  await view.rerender(at('next'));
  expect(screen.queryByTestId('game', hidden)).toBeNull();
  expect(screen.getByText('milestone leaving', hidden)).toBeTruthy();
  await wait(320);
  expect(screen.queryByTestId('milestone', hidden)).toBeNull();
  expect(drawn('next').opacity).toBe(1);
});

it('is over in 150ms under reduce motion', async () => {
  mockReduced = true;
  const view = await render(at('game'));
  await view.rerender(at('milestone'));
  await wait(128);
  expect(screen.queryByTestId('game', hidden)).toBeTruthy();
  await wait(48);
  expect(screen.queryByTestId('game', hidden)).toBeNull();
});
