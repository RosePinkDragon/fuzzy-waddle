/**
 * Animation timings, in one place (#112). Components never hold a duration of their own: they read it here,
 * so later #109 work adds its keys beside these and stays inside one budget.
 *
 * Plain TypeScript, no React or Reanimated. Game holds (`solvedPauseMs`, `flopDelayMs`) stay in
 * `src/game/config.ts`, because the controller and `useFlopDelay` use them as game rules. New beats must fit
 * inside those holds.
 */
export const MOTION = Object.freeze({
  /**
   * How long a board's buttons ignore taps after a tap that can be doubled onto them (#258, `lib/tapGuard`):
   * letter keys after "Play Level N", power-ups after the Adventure card. The default transition's length.
   * Not motion: reduce motion keeps it.
   */
  tapGuardMs: 280,
  /**
   * A saved run that loads in less than `loadingDelayMs` shows only the plain background; a slower one fades the
   * loading state in over `loadingFadeMs`, which then stays at least `loadingHoldMs`, so it never flickers (#113).
   * Waits, not motion: reduce motion keeps them.
   */
  loadingDelayMs: 300,
  loadingHoldMs: 300,
  loadingFadeMs: 150,
  /** One turn of the loading spinner. */
  spinnerLoopMs: 1000,
  /** One flutter of the hero's scarf on the cold-start screen; `public/index.html` writes it out. */
  scarfLoopMs: 2400,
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
  /** Cricket's and Filmy's fail beat (#117, #239). It must end by their `flopDelayMs`, when the flop screen appears. */
  failBeatMs: 1200,
  /** Safar's fall (#215, #236): longer, as is Safar's `flopDelayMs`, which it must end by. */
  safarFailBeatMs: 2000,
  /** Tyohar's blast (#225), which `flopDelayMs('tyohar')` must hold for. */
  tyoharFailBeatMs: 2000,
  /** Khana's cooker blast (#249), which `flopDelayMs('khana')` must hold for. */
  khanaFailBeatMs: 2000,
  /** How long the last life's dal, steam and shake lines take to come to rest as the blast starts (#250). */
  khanaFailRestMs: 80,
  /** Khana's Undo (#250): longer than `reliefMs`, which everyone else, and the lives sign, keep. */
  khanaUndoMs: 600,
  /** When the blast goes off: no firework goes up after it, and one still climbing goes out (#225). */
  tyoharFailBangMs: 320,
  /** By now the last sparks of a burst already in the sky are gone (#225). */
  tyoharFailSparksGoneMs: 1114,
  /**
   * Tyohar's Undo (#226), inside `reliefMs`: when the diya relights, when the fuse behind the spark is whole
   * again, and how long the spark takes to run back.
   */
  undoDiyaMs: 60,
  undoFuseMs: 150,
  undoSparkMs: 200,
  /**
   * Tyohar's win (#227), on `tyoharWinBeatMs`: how long before its track shows it a picture is mounted, hidden, so
   * that a late timer leaves no gap, and how long after its track hides it it is dropped: the animation clock
   * starts behind the timers, and what takes over is still hidden until the clock gets there. Khana's blast waits
   * that long after `khanaFailRestMs` too.
   */
  winMountLeadMs: 100,
  winUnmountLagMs: 100,
  /** Under reduce motion, the fail beat holds its first still this long, then fades to its last (#189). */
  failHoldReducedMs: 300,
  /** A step up to a worse danger stage (#189). A step down takes `reliefMs`. */
  stageChangeMs: 400,
  /** The step into the last life, which changes more. */
  lastLifeChangeMs: 450,
  /** The same two steps in Safar and Tyohar, about half as fast (#236), and in Khana (#248). */
  unhurriedStageChangeMs: 800,
  unhurriedLastLifeChangeMs: 900,
  /** In those three, a step to a worse stage swaps its art this fast, from its start; what travels takes the whole. */
  stageCrossfadeMs: 200,
  /** Tyohar's monkey running to the fuse as it is lit (#236), and then swapping to the next stage's art on the spot. */
  tyoharRunMs: 1400,
  tyoharRunArriveMs: 120,
  /**
   * One round of each stage's clock, and of the sky's (#192). A part may make several whole cycles in a round
   * (`Loop.cycles`), and no cycle is shorter than a second, so nothing flashes.
   */
  skyLoopMs: 12000,
  /** Filmy's are one cycle of the hero and his stage; its clock's round is longer (`FILMY_CROC_PACE`). */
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
   * Khana's stage clocks (#248, design/source/KhanaStageMotion), and the one for its kitchen: the stars, city
   * windows and hanging ladle under every stage, which a stage change never restarts.
   */
  khanaCalmLoopMs: 9600,
  khanaUneasyLoopMs: 4000,
  khanaDangerLoopMs: 3200,
  khanaLastLifeLoopMs: 2400,
  kitchenLoopMs: 24000,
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
  fireworkFirstLeftMs: 600,
  fireworkFirstRightMs: 4600,
  fireworkGapMinMs: 3000,
  fireworkGapMaxMs: 7800,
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
  /** Safar's, Tyohar's and Khana's own, longer (#236). Each must end by its category's `solvedPauseMs`. */
  safarWinBeatMs: 2400,
  /** Khana's (#250). */
  khanaWinBeatMs: 2400,
  tyoharWinBeatMs: 2200,
  /** How long an Undo stays news on the screen (Cricket's NOT OUT), unless a guess counts first. Play goes on. */
  undoHoldMs: 1200,
});

export type MotionKey = keyof typeof MOTION;

/**
 * Filmy's crocodile takes 8/5 (1.6) times as long over its loops as they were drawn for (#200). So a stage's
 * round is 8 of the stage's own cycles (`MOTION.*LoopMs`), in which the crocodile makes only 5.
 */
export const FILMY_CROC_PACE = Object.freeze({ stage: 8, croc: 5 });

/** A beat's old times and the new ones they move to, straight lines between (design/source/SlowerScenes.md). */
export type TimeTable = readonly (readonly [old: number, now: number])[];

/**
 * The beats slowed by #236. Their tracks keep the clock of `design/source/`, and each key moves through its
 * beat's table (`warpTracks`), so an ease is stretched whole.
 */
export const SAFAR_FALL_TIMES: TimeTable = [[0, 0], [100, 250], [420, 820], [770, 1380], [850, 1480], [1200, MOTION.safarFailBeatMs]];
export const TYOHAR_BLAST_TIMES: TimeTable = [[0, 0], [130, MOTION.tyoharFailBangMs], [480, 860], [870, 1480], [1200, MOTION.tyoharFailBeatMs]];
export const SAFAR_WIN_TIMES: TimeTable = [[0, 0], [380, 950], [680, 1500], [880, 1850], [1100, MOTION.safarWinBeatMs]];
export const TYOHAR_WIN_TIMES: TimeTable = [[0, 0], [1100, MOTION.tyoharWinBeatMs]];

/** Cricket's bowled beat, slowed by #239: its tracks move through this, as the beats above do. */
export const CRICKET_BOWLED_TIMES: TimeTable = [[0, 0], [110, 150], [150, 230], [420, 580], [600, 810], [780, 1090], [900, MOTION.failBeatMs]];
/** His bounce (down, up, down) was too short on that table, so his own track has these times instead. */
export const CRICKET_BOUNCE_TIMES: TimeTable = [[0, 0], [110, 150], [150, 230], [420, 580], [470, 650], [520, 730], [570, 810]];

/** The steps of the last-life zoom, in order: the scale to reach, and the share of `pulseMs` it takes. */
export const LAST_LIFE_PULSE: readonly { scale: number; share: number }[] = [
  { scale: 1.05, share: 0.25 },
  { scale: 1, share: 0.25 },
  { scale: 1.03, share: 0.2 },
  { scale: 1, share: 0.3 },
];

/** Filmy's fail beat: its frames in order, each with the share of `failBeatMs` it lasts (#189, #239). */
export const FAIL_BEAT = Object.freeze([
  { frame: 'slip', share: 220 / 1200 },
  { frame: 'fall', share: 370 / 1200 },
  { frame: 'splash', share: 240 / 1200 },
  { frame: 'gulp', share: 220 / 1200 },
  { frame: 'gone', share: 150 / 1200 },
] as const);

/** Cricket's bowled beat (#204, design/source/CricketFailBeat), with its own shares of `failBeatMs` (#239). */
export const CRICKET_FAIL_BEAT = Object.freeze([
  { frame: 'miss', share: 230 / 1200 },
  { frame: 'hit', share: 350 / 1200 },
  { frame: 'land', share: 230 / 1200 },
  { frame: 'dazed', share: 233 / 1200 },
  { frame: 'out', share: 157 / 1200 },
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
 * Safar's win (#217, design/source/SafarUndoWin.tracks.js), on `safarWinBeatMs`: the stage, the run, the leap
 * and the knee slide. From danger and the last life (`SAFAR_WIN_LAST_LIFE_BEAT`) the bridge mends before the run.
 */
export const SAFAR_WIN_BEAT = Object.freeze([
  { frame: 'from', share: 150 / 2400 },
  { frame: 'run', share: 800 / 2400 },
  { frame: 'leap', share: 550 / 2400 },
  { frame: 'kneel', share: 900 / 2400 },
] as const);

export const SAFAR_WIN_LAST_LIFE_BEAT = Object.freeze([
  { frame: 'from', share: 75 / 2400 },
  { frame: 'mend', share: 400 / 2400 },
  { frame: 'run', share: 475 / 2400 },
  { frame: 'leap', share: 550 / 2400 },
  { frame: 'kneel', share: 900 / 2400 },
] as const);

/** The opacity the lives sign fades up from on a relief beat. */
export const RELIEF_FADE_FROM = 0.3;

/**
 * A move from one screen to the next (#257, `design/source/DefaultTransition.dc.html`). The backgrounds hold
 * still and change in one frame; only content fades and slides. Times are ms from the start of the move.
 * A theme may carry its own (`Theme.transition`); the arriving theme's wins.
 */
export interface ScreenTransition {
  /** How far content slides: a card on top goes right of its place, the one under it left. */
  slidePx: number;
  /** Both screens share one background: the old content is gone by `outMs`, the new one comes in between. */
  sameTheme: { outMs: number; inStartMs: number; inEndMs: number };
  /** The backgrounds differ: old content out by `swapMs`, the background changes in that frame, then new in. */
  betweenThemes: { swapMs: number; inEndMs: number };
}

export const DEFAULT_TRANSITION: ScreenTransition = Object.freeze({
  slidePx: 16,
  sameTheme: Object.freeze({ outMs: 160, inStartMs: 80, inEndMs: 280 }),
  betweenThemes: Object.freeze({ swapMs: 120, inEndMs: 280 }),
});

/** Under reduce motion, every theme: a short fade and no slide. */
export const REDUCED_TRANSITION: ScreenTransition = Object.freeze({
  slidePx: 0,
  sameTheme: Object.freeze({ outMs: 150, inStartMs: 0, inEndMs: 150 }),
  betweenThemes: Object.freeze({ swapMs: 75, inEndMs: 150 }),
});
