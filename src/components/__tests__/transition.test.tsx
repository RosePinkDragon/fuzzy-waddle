/**
 * #257: which card and which way. The layers are given a card animation by hand, with the focus and route
 * key mocked, and their opacity is read back.
 */
import { render, screen } from '@testing-library/react-native';
import { CardAnimationContext, type StackCardInterpolationProps } from 'expo-router/js-stack';
import { Animated, Easing, Platform, StyleSheet, Text } from 'react-native';

import { moveStore } from '@/lib/transition';
import { DEFAULT_TRANSITION } from '@/themes/motion';

import { TransitionLayers, transitionStackOptions } from '../transition';

let mockFocused = true;
let mockKey = 'a';
let mockReduced = false;
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused, useRoute: () => ({ key: mockKey }) }));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduced }));

const RED = '#200000';
const BLUE = '#000020';

/** A card at `current`, with the card over it at `next` if there is one. */
const card = (current: number, next?: number) =>
  ({
    current: { progress: new Animated.Value(current) },
    next: next === undefined ? undefined : { progress: new Animated.Value(next) },
  }) as unknown as StackCardInterpolationProps;

/** The style of the layers, as drawn: React Native resolves an animated value's current number. */
function layers() {
  const root = screen.getByTestId('layers');
  const [bg, content] = root.children as unknown as { props: { style: never; renderToHardwareTextureAndroid?: boolean } }[];
  const style = StyleSheet.flatten(content.props.style) as { opacity: number; transform: { translateX: number }[] };
  return {
    taps: (StyleSheet.flatten(root.props.style) as { pointerEvents: string }).pointerEvents,
    bg: (StyleSheet.flatten(bg.props.style) as { opacity: number }).opacity,
    opacity: style.opacity,
    x: style.transform[0].translateX + 0, // no -0
    texture: content.props.renderToHardwareTextureAndroid,
  };
}

/** Arrive from a screen of `from`, then draw this screen. */
async function draw(value: StackCardInterpolationProps, { color = BLUE, from = RED, known = true, transition = DEFAULT_TRANSITION } = {}) {
  moveStore.arrive(`from-${Math.random()}`, from);
  return render(
    <CardAnimationContext value={value}>
      <TransitionLayers color={color} known={known} transition={transition} testID="layers">
        <Text>content</Text>
      </TransitionLayers>
    </CardAnimationContext>,
  );
}

let n = 0;
beforeEach(() => {
  mockFocused = true;
  mockReduced = false;
  mockKey = `route-${n++}`;
});

it('hides a new top card at the start of a push, and takes its taps at once', async () => {
  await draw(card(0));
  expect(layers()).toMatchObject({ opacity: 0, x: 16, bg: 0, taps: 'auto', texture: true });
});

it('shows it in place at the end', async () => {
  await draw(card(1));
  expect(layers()).toMatchObject({ opacity: 1, x: 0, bg: 1 });
});

it('leaves the card under a push in place at first, and deaf to taps', async () => {
  mockFocused = false;
  await draw(card(1, 0));
  expect(layers()).toMatchObject({ opacity: 1, x: 0, bg: 1, taps: 'none' });
});

it('reads the card under another from that one, so it slides left, never right', async () => {
  mockFocused = false;
  await draw(card(1, 1));
  expect(layers()).toMatchObject({ opacity: 0, x: -16, bg: 1 });
});

it('brings the card under back in on a pop, while the top one leaves to the right', async () => {
  await draw(card(1, 0));
  expect(layers()).toMatchObject({ opacity: 1, x: 0, bg: 1, taps: 'auto' });
  await screen.unmount();
  mockFocused = false;
  mockKey = 'leaving';
  await draw(card(0));
  expect(layers()).toMatchObject({ opacity: 0, x: 16, bg: 0, taps: 'none' });
});

it('leaves no background over the screen below while one colour moves to itself', async () => {
  await draw(card(0.9), { color: RED });
  expect(layers().bg).toBe(0);
});

it('swaps the background part-way between colours, and for a colour not known yet', async () => {
  await draw(card(0.9));
  expect(layers().bg).toBe(1);
  await screen.unmount();
  mockKey = 'unknown';
  await draw(card(0.9), { color: RED, known: false });
  expect(layers().bg).toBe(1);
});

it("moves as the arriving theme's own transition says", async () => {
  await draw(card(0), { transition: { ...DEFAULT_TRANSITION, slidePx: 40 } });
  expect(layers().x).toBe(40);
});

it('does not slide under reduce motion', async () => {
  mockReduced = true;
  await draw(card(0));
  expect(layers()).toMatchObject({ opacity: 0, x: 0 });
});

it('is drawn at rest outside a stack', async () => {
  await render(
    <TransitionLayers color={BLUE} testID="layers">
      <Text>content</Text>
    </TransitionLayers>,
  );
  expect(StyleSheet.flatten(screen.getByTestId('layers').props.style)).toMatchObject({ backgroundColor: BLUE });
  expect(screen.getByText('content')).toBeTruthy();
});

// The screens turn a card's progress back into time, which only works if the stack runs it this way.
describe('the stack options', () => {
  const os = Platform.OS;
  afterEach(() => {
    Platform.OS = os;
  });
  const spec = (reduced = false) => transitionStackOptions(reduced).transitionSpec!;
  const eased = (side: 'open' | 'close', x: number) => (spec()[side].config as { easing(x: number): number }).easing(x);

  it('run every move over 280 ms, and 150 ms under reduce motion', () => {
    expect(transitionStackOptions(false).animation).toBe('default');
    for (const side of ['open', 'close'] as const) {
      expect(spec()[side]).toMatchObject({ animation: 'timing', config: { duration: 280 } });
      expect(spec(true)[side]).toMatchObject({ config: { duration: 150 } });
    }
    expect(spec().open.config).toMatchObject({ easing: Easing.linear });
  });

  it.each(['android', 'web'] as const)('jump a close on %s, so the screen uncovered takes taps at once', (name) => {
    Platform.OS = name;
    expect(1 - eased('close', 1 / 17)).toBeLessThanOrEqual(0.1);
  });

  it('keep it linear on iOS, for the swipe back', () => {
    Platform.OS = 'ios';
    expect(eased('close', 0.25)).toBeCloseTo(0.25);
  });
});

it('reads a jumped close from the progress that is left, on Android', async () => {
  const os = Platform.OS;
  Platform.OS = 'android';
  mockFocused = false;
  // Halfway through the move back, the closing card has 0.05 of its progress left. From one red to another.
  moveStore.arrive('before', RED);
  await draw(card(0.05), { color: RED });
  Platform.OS = os;
  expect(layers().opacity).toBeCloseTo(1 - 140 / 160);
});
