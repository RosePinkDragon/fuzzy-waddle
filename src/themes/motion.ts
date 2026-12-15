/**
 * Animation timings, in one place (#112). Components never hold a duration of their own: they read it here,
 * so later #109 work adds its keys beside these and stays inside one budget.
 *
 * Plain TypeScript, no React or Reanimated. Game holds (`SOLVED_PAUSE_MS`, `FLOP_DELAY_MS`) stay in
 * `src/game/config.ts`, because the controller and `useFlopDelay` use them as game rules. New beats must fit
 * inside those holds.
 */
export const MOTION = Object.freeze({
  /** A revealed answer tile pops in. */
  tilePopMs: 160,
  /** A win or flop stamp drops onto the scene. */
  stampDropMs: 260,
  /** Under reduce motion, a pop or drop becomes a plain fade of this length. */
  reducedFadeMs: 150,
});

export type MotionKey = keyof typeof MOTION;
