import { AccessibilityInfo, Platform } from 'react-native';

/**
 * The app's one reduce-motion source (#112). It reads React Native's `AccessibilityInfo`, which follows the
 * setting live on iOS, Android and the web (`prefers-reduced-motion`). Reanimated's own `useReducedMotion`
 * reads it only once at start-up, so nothing in the app uses that.
 *
 * Pure TypeScript with an injected environment, so the logic is tested without a device.
 */
export interface ReducedMotionEnv {
  /** The value to report before the first query answers. */
  seed: boolean;
  /** Asks the platform for the current setting. */
  query(): Promise<boolean>;
  /** Starts listening for changes. May return nothing (react-native-web returns nothing without `matchMedia`). */
  listen(onChange: (reduced: boolean) => void): { remove(): void } | void | undefined;
}

export interface ReducedMotionSource {
  /** The current setting. */
  get(): boolean;
  /** Calls `fn` whenever the setting changes. Returns an unsubscribe function. */
  subscribe(fn: () => void): () => void;
  /** Attaches the platform listener and asks for the first value. Safe to call again. */
  start(): void;
  /** Detaches the platform listener and drops all subscribers. For tests. */
  dispose(): void;
}

export function createReducedMotionSource(env: ReducedMotionEnv): ReducedMotionSource {
  let value = env.seed;
  let started = false;
  // A change event beats a query answer that arrives later, because the event is newer.
  let eventSeen = false;
  let platformSub: { remove(): void } | void | undefined;
  const subscribers = new Set<() => void>();

  function set(next: boolean) {
    if (next === value) return;
    value = next;
    for (const fn of [...subscribers]) fn();
  }

  function start() {
    if (started) return;
    started = true;
    eventSeen = false;
    platformSub = env.listen((reduced) => {
      eventSeen = true;
      set(reduced);
    });
    env.query().then(
      (reduced) => {
        if (!eventSeen) set(reduced);
      },
      () => {
        // A failed query keeps the current value.
      },
    );
  }

  return {
    get() {
      start();
      return value;
    },
    subscribe(fn) {
      start();
      subscribers.add(fn);
      return () => {
        subscribers.delete(fn);
      };
    },
    start,
    dispose() {
      platformSub?.remove?.();
      platformSub = undefined;
      subscribers.clear();
      started = false;
    },
  };
}

const QUERY = '(prefers-reduced-motion: reduce)';

/** On the web the browser answers at once, so the first frame is already right. */
function webSeed(): boolean {
  if (Platform.OS !== 'web') return false;
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(QUERY).matches;
}

/**
 * The app's single instance. It has one platform listener for the whole life of the app, attached when this
 * module loads, which is deliberate and not a leak. Components reach it through `useReduceMotion`.
 */
export const reducedMotion = createReducedMotionSource({
  seed: webSeed(),
  query: () => AccessibilityInfo.isReduceMotionEnabled(),
  listen: (onChange) => AccessibilityInfo.addEventListener('reduceMotionChanged', onChange),
});

reducedMotion.start();
