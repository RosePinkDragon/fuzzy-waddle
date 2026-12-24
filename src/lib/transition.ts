/**
 * The maths of a move between two screens (#257). Plain TypeScript, no React.
 *
 * The stack gives a card one linear progress, 0 (away) to 1 (in place). These turn it into the card's content
 * opacity and background for a `ScreenTransition`. Which way the progress runs depends on the card: the one on
 * top opens as it arrives and closes as it leaves, and the one under it is read from the top card's progress.
 */
import { DEFAULT_TRANSITION, REDUCED_TRANSITION, type ScreenTransition } from '@/themes/motion';

export interface Curve {
  inputRange: number[];
  outputRange: number[];
}

export interface Side {
  /** The card on top of the two. */
  top: boolean;
  /** The screen being moved to (the focused one), not the one being left. */
  arriving: boolean;
  /** Both screens have the same background colour. */
  sameColor: boolean;
  timing: ScreenTransition;
  /** How long the stack's card animation runs. */
  ms: number;
  /** How much of a card's progress a close runs through: see `closeEasing`. */
  closeSpan: number;
}

/** The JS stack takes no taps on the card under another while that one's progress is above this (`CardContainer`). */
export const INERT_ABOVE = 0.1;

/**
 * The close's easing: the first frame jumps to `span` of progress left, and the rest runs evenly. With
 * `INERT_ABOVE` the card uncovered takes taps at once; the curves read time back out of what is left. A
 * span of 1 is linear.
 */
export const closeEasing =
  (span: number) =>
  (x: number): number =>
    x <= 0 ? 0 : 1 - span * (1 - x);

/** Narrow enough that no frame lands inside it, so a background is never part-way. */
const STEP = 1e-6;
/** The points the arriving content's ease-out is sampled at: native drivers take no easing here. */
const SAMPLES = 8;

export const transitionMs = (t: ScreenTransition): number =>
  Math.max(t.sameTheme.outMs, t.sameTheme.inEndMs, t.betweenThemes.inEndMs);

/** One length for every card of the stack: long enough for the longest theme's transition. */
export function moveMs(reduced: boolean, themed: (ScreenTransition | undefined)[] = []): number {
  if (reduced) return transitionMs(REDUCED_TRANSITION);
  return Math.max(...[DEFAULT_TRANSITION, ...themed].map((t) => transitionMs(t ?? DEFAULT_TRANSITION)));
}

/** The arriving theme's own transition, else the default. Reduce motion beats both. */
export function transitionFor(themed: ScreenTransition | undefined, reduced: boolean): ScreenTransition {
  return reduced ? REDUCED_TRANSITION : (themed ?? DEFAULT_TRANSITION);
}

/** Content opacity over the card's progress: the old one goes out linearly, the new one comes in easing out. */
export function contentCurve({ top, arriving, sameColor, timing, ms, closeSpan }: Side): Curve {
  // Time against opacity.
  const points: [number, number][] = [];
  if (arriving) {
    const start = sameColor ? timing.sameTheme.inStartMs : timing.betweenThemes.swapMs;
    const end = sameColor ? timing.sameTheme.inEndMs : timing.betweenThemes.inEndMs;
    points.push([0, 0]);
    for (let i = 0; i <= SAMPLES; i++) points.push([start + ((end - start) * i) / SAMPLES, 1 - (1 - i / SAMPLES) ** 2]);
    points.push([ms, 1]);
  } else {
    points.push([0, 1], [sameColor ? timing.sameTheme.outMs : timing.betweenThemes.swapMs, 0], [ms, 0]);
  }
  // A top card arrives as its progress rises and leaves as it falls; the card under it is the other way round.
  // Rising is a card opening; falling is one closing, from `closeSpan` down (above that it is the start).
  const rising = top === arriving;
  const unique = [...new Map(points)];
  if (!rising) unique.reverse();
  return { inputRange: unique.map(([t]) => (rising ? t / ms : closeSpan * (1 - t / ms))), outputRange: unique.map(([, o]) => o) };
}

/**
 * The background of the card on top (the one under it is always painted). Between two colours it changes in one
 * frame at `swapMs`. With one colour it is only painted at rest, so the content below shows through.
 */
export function backgroundCurve({ arriving, sameColor, timing, ms, closeSpan }: Omit<Side, 'top'>): Curve {
  const swap = timing.betweenThemes.swapMs / ms;
  const from = sameColor ? 1 - STEP : arriving ? swap : closeSpan * (1 - swap) + STEP;
  const at = Math.min(Math.max(from, 2 * STEP), 1);
  return { inputRange: [0, at - STEP, at, 1], outputRange: [0, 0, 1, 1] };
}

/** What the two screens of the current move share. */
export interface Move {
  /** The arriving screen's own transition, if its theme has one. */
  transition?: ScreenTransition;
  sameColor: boolean;
  /** True from the moment a screen is moved to until the stack says the move ended. */
  moving: boolean;
}

export interface MoveStore {
  get(): Move;
  subscribe(fn: () => void): () => void;
  /**
   * The focused screen of route `key` reports itself. A new key starts a move; the same key only updates the
   * colour for the next one, and gives the move its transition if the theme wasn't known until now. A `null`
   * colour (not known yet) counts as a different one.
   */
  arrive(key: string, color: string | null, transition?: ScreenTransition): void;
  settle(): void;
}

export function createMoveStore(): MoveStore {
  let move: Move = { sameColor: false, moving: false };
  let front: { key: string; color: string | null } | null = null;
  const subscribers = new Set<() => void>();
  const set = (next: Move) => {
    move = next;
    for (const fn of [...subscribers]) fn();
  };
  return {
    get: () => move,
    subscribe(fn) {
      subscribers.add(fn);
      return () => void subscribers.delete(fn);
    },
    arrive(key, color, transition) {
      if (front?.key === key) {
        const learnt = front.color === null && color !== null;
        front.color = color;
        if (learnt && transition !== move.transition) set({ ...move, transition });
        return;
      }
      const from = front;
      front = { key, color };
      set({ transition, sameColor: color !== null && from?.color === color, moving: from !== null });
    },
    settle() {
      if (move.moving) set({ ...move, moving: false });
    },
  };
}

/** The app's one store: there is one stack. */
export const moveStore = createMoveStore();
