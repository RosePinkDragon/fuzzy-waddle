/**
 * Animation timings, in one place (#112). Components never hold a duration of their own: they read it here,
 * so later #109 work adds its keys beside these and stays inside one budget.
 *
 * Plain TypeScript, no React or Reanimated. Game holds (`SOLVED_PAUSE_MS`, `flopDelayMs(category)`) stay in
 * `src/game/config.ts`, because the controller and `useFlopDelay` use them as game rules. New beats must fit
 * inside those holds.
 */
export const MOTION = Object.freeze({
  /** A revealed answer tile pops in. */
  tilePopMs: 160,
  /** A win or flop stamp drops onto the scene. */
  stampDropMs: 260,
  /** Under reduce motion, a pop or drop becomes a plain fade of this length. Also a danger stage change then (#189). */
  reducedFadeMs: 150,
  /** The last-life zoom on web: two beats, split by `LAST_LIFE_PULSE` (#116). */
  pulseMs: 600,
  /** The relief beat when lives come back on the word on screen. Keys stay live. */
  reliefMs: 360,
  /** The fail beat the scene art plays (#117). It must end by `flopDelayMs(category)`, when the flop screen appears. */
  failBeatMs: 900,
  /** Safar's fall (#215): longer, as is Safar's `flopDelayMs`, which it must end by. */
  safarFailBeatMs: 1200,
  /** Tyohar's blast (#225), which `flopDelayMs('tyohar')` must hold for. */
  tyoharFailBeatMs: 1200,
  /** When the blast goes off: no firework goes up after it, and one still climbing goes out (#225). */
  tyoharFailBangMs: 130,
  /** By now the last sparks of a burst already in the sky are gone (#225). */
  tyoharFailSparksGoneMs: 640,
  /**
   * Tyohar's Undo (#226), inside `reliefMs`: when the diya relights, when the fuse behind the spark is whole
   * again, and how long the spark takes to run back.
   */
  undoDiyaMs: 60,
  undoFuseMs: 150,
  undoSparkMs: 200,
  /**
   * Tyohar's win (#227), on `winBeatMs`: how long before its track shows it a picture is mounted, hidden, so
   * that a late timer leaves no gap, and how long after its track hides it it is dropped: the animation clock
   * starts behind the timers, and what takes over is still hidden until the clock gets there.
   */
  winMountLeadMs: 100,
  winUnmountLagMs: 100,
  /** Under reduce motion, the fail beat holds its first still this long, then fades to its last (#189). */
  failHoldReducedMs: 300,
  /** A step up to a worse danger stage (#189). A step down takes `reliefMs`. */
  stageChangeMs: 400,
  /** The step into the last life, which changes more. */
  lastLifeChangeMs: 450,
  /**
   * One round of each stage's clock, and of the sky's (#192). A part may make several whole cycles in a round
   * (`Loop.cycles`), and no cycle is shorter than a second, so nothing flashes.
   */
  skyLoopMs: 12000,
  calmLoopMs: 9600,
  uneasyLoopMs: 2000,
  dangerLoopMs: 1400,
  lastLifeLoopMs: 1200,
  /** Cricket's stage clocks (#203), slower than Filmy's at every tense stage. Its ground runs on `skyLoopMs`. */
  cricketCalmLoopMs: 9600,
  cricketUneasyLoopMs: 3600,
  cricketDangerLoopMs: 2800,
  cricketLastLifeLoopMs: 2000,
  /**
   * Safar's stage clocks (#213, design/source/SafarStageMotion), and the one for its valley: the sky, clouds,
   * flags, far lights, mist and birds under every stage, which a stage change never restarts.
   */
  safarCalmLoopMs: 9600,
  safarUneasyLoopMs: 4000,
  safarDangerLoopMs: 3200,
  safarLastLifeLoopMs: 2400,
  valleyLoopMs: 24000,
  /**
   * Tyohar's stage clocks (#223, design/source/TyoharStageMotion), and the one for its mohalla: the stars,
   * windows, door, bulbs, kandeel and diya flames under every stage, which a stage change never restarts.
   */
  tyoharCalmLoopMs: 9600,
  tyoharUneasyLoopMs: 4000,
  tyoharDangerLoopMs: 3200,
  tyoharLastLifeLoopMs: 2400,
  mohallaLoopMs: 24000,
  /**
   * Tyohar's fireworks (#224, design/source/TyoharFireworks): how long a flipbook frame stays, each launcher's
   * wait before its first rocket, and the shortest and longest gap, picked at random, after a burst.
   */
  fireworkFrameMs: 70,
  fireworkFirstLeftMs: 300,
  fireworkFirstRightMs: 1500,
  fireworkGapMinMs: 600,
  fireworkGapMaxMs: 2200,
  /**
   * Safar's toy train (#214): how long it takes to cross from just out of sight on one side to just out of
   * sight on the other, and the shortest and longest wait, picked at random, before it comes back.
   */
  safarTrainRunMs: 16000,
  safarTrainGapMinMs: 4000,
  safarTrainGapMaxMs: 12000,
  /** The wicket number on Cricket's scoreboard pops up and back as a wicket falls. */
  wicketPopMs: 160,
  /** The beat of a solved word (#205). It must end by `SOLVED_PAUSE_MS`, when the next word comes up. */
  winBeatMs: 1100,
  /** How long an Undo stays news on the screen (Cricket's NOT OUT), unless a guess counts first. Play goes on. */
  undoHoldMs: 1200,
});

export type MotionKey = keyof typeof MOTION;

/** The steps of the last-life zoom, in order: the scale to reach, and the share of `pulseMs` it takes. */
export const LAST_LIFE_PULSE: readonly { scale: number; share: number }[] = [
  { scale: 1.05, share: 0.25 },
  { scale: 1, share: 0.25 },
  { scale: 1.03, share: 0.2 },
  { scale: 1, share: 0.3 },
];

/** The fail beat's frames in order, each with the share of `failBeatMs` it lasts (#189). */
export const FAIL_BEAT = Object.freeze([
  { frame: 'slip', share: 1 / 6 },
  { frame: 'fall', share: 0.3 },
  { frame: 'splash', share: 0.2 },
  { frame: 'gulp', share: 1 / 6 },
  { frame: 'gone', share: 1 / 6 },
] as const);

/** Cricket's bowled beat (#204, design/source/CricketFailBeat): the same shares of `failBeatMs` as Filmy's. */
export const CRICKET_FAIL_BEAT = Object.freeze([
  { frame: 'miss', share: 1 / 6 },
  { frame: 'hit', share: 0.3 },
  { frame: 'land', share: 0.2 },
  { frame: 'dazed', share: 1 / 6 },
  { frame: 'out', share: 1 / 6 },
] as const);

/** Cricket's winning six (#205, design/source/CricketDRS): the swing, the six and the jump, on `winBeatMs`. */
export const CRICKET_SIX_BEAT = Object.freeze([
  { frame: 'before', share: 130 / 1100 },
  { frame: 'swing', share: 520 / 1100 },
  { frame: 'jump', share: 450 / 1100 },
] as const);

/** Safar's Undo repair (#216, design/source/SafarUndoWin.tracks.js): the old stage, the mend and the new one, on `reliefMs`. */
export const SAFAR_UNDO_BEAT = Object.freeze([
  { frame: 'from', share: 50 / 360 },
  { frame: 'mend', share: 200 / 360 },
  { frame: 'to', share: 110 / 360 },
] as const);

/**
 * Safar's win (#217, design/source/SafarUndoWin.tracks.js), on `winBeatMs`: the stage, the run, the leap and
 * the knee slide. From the last life the bridge mends before the run.
 */
export const SAFAR_WIN_BEAT = Object.freeze([
  { frame: 'from', share: 60 / 1100 },
  { frame: 'run', share: 320 / 1100 },
  { frame: 'leap', share: 300 / 1100 },
  { frame: 'kneel', share: 420 / 1100 },
] as const);

export const SAFAR_WIN_LAST_LIFE_BEAT = Object.freeze([
  { frame: 'from', share: 30 / 1100 },
  { frame: 'mend', share: 160 / 1100 },
  { frame: 'run', share: 190 / 1100 },
  { frame: 'leap', share: 300 / 1100 },
  { frame: 'kneel', share: 420 / 1100 },
] as const);

/** The opacity the lives sign fades up from on a relief beat. */
export const RELIEF_FADE_FROM = 0.3;
