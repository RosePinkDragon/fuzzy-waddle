/**
 * The exact movement of Safar's Undo repair (#216) and win (#217). SafarUndoWin, SafarUndoMotion, SafarWinMotion and
 * the preview are all drawn from these numbers, so copy them as they are.
 *
 * The win's times are on its old 1100 ms clock: the app plays them over 2400 ms, by the table in SlowerScenes.md
 * (#236), which has the fireworks' own times too. The Undo's are as played.
 *
 * Keys are those of src/themes/scenes/hero/tracks.tsx: [at ms, { x, y, r, o }, ease]. A pose is relative to the art
 * as drawn; what is left out is 0 (opacity 1). The ease is how the part gets to that key: steadily, 'in' (speeds
 * up), 'out' (slows down) or 'step' (a jump at that time). Two keys at one time are a cut to the next frame's art. There is no scale anywhere.
 *
 * Which art each frame shows (new art: SafarUndoWinArt; the rest is the stage stills'):
 *   Undo  from: the old stage. mend: hop, goat, friends, the new stage's rail, the old deck (and danger's hole) or,
 *         from the last life, the bare rope. to: the new stage. The loose planks show until 250, then its deck has them.
 *   Win   from: the stage. After it: goat, friends and the run, leap or kneel, on the stage's own deck, rail and hole.
 *         Last life: mend is the hop, the bare rope and calm's rail, then calm's deck and rail to the end.
 *   The wreck and tint stay under the first two frames until their tracks fade them.
 *
 * Drawn from the back: tint, fireworks, petals, flags, deck, wrecks, rail, glow, planks, posts, friends, goat,
 * spit, kicks, hero, hole, sparks, effects. `bridge`, `tint` and `glow` are slots, not data-move names: wrap the
 * slot in the track. A key the table leaves out does not move.
 */
// The hero's hips as drawn in each stage still, and in the new poses (SafarUndoWinArt).
const HIPS = { calm: [186, 136], uneasy: [186, 140], danger: [187, 142], lastLife: [181, 166] };
const HOP = [186, 139];
const RUN = [187, 140];
/** The goat never leaves his spot. These are his own joints, in his own coordinates, as in SAFAR_LOOPS. */
const NECK = [11, -22];
const CHIN = [19, -31];
const RUMP = [-14, -24];

/** The rope he spits out: up off his teeth, over the edge and down into the gorge. */
const spit = (at) => ({
  pivot: [66, 118],
  keys: [
    [0, { o: 0 }],
    [at, {}, 'step'],
    [at + 70, { x: 10, y: -9, r: 70 }, 'out'],
    [at + 190, { x: 25, y: 30, r: 210 }, 'in'],
    [at + 240, { x: 30, y: 58, r: 270, o: 0 }],
  ],
});

/** The planks are drawn on danger's rope. The calm and uneasy ropes hang lower, by this much at the middle. */
const SAG = { calm: 1, uneasy: 2.5, danger: 0 };
/** Each plank group: how far it is towards the middle of the rope (1), so how much of the sag it takes. */
const PLANKS = { p1: 0.13, p2: 0.36, p3: 0.56, p4: 0.72, p5: 0.84, p6: 0.93, p7: 0.98, p8: 1, p9: 0.98 };

/** The planks that come back, from the cliffs inwards. An Undo that keeps the stage brings p4. */
function returning(from, to) {
  if (from === to) return ['p4'];
  if (from === 'lastLife') return ['p1', 'p2', 'p4', 'p6', 'p7'];
  return from === 'danger' ? ['p3', 'p8', 'p9'] : ['p5'];
}

const round = (n) => Math.round(n * 10) / 10;

/** Up out of the gorge as it fades in, a little too high, then down onto the rope. */
const rise = (start, up, down, seat) => ({
  keys: [[start, { y: 30, o: 0 }], [start + up, { y: round(seat - 5) }, 'out'], [start + up + down, { y: seat }, 'in']],
});

function planks(names, sag, start, step, up, down) {
  return Object.fromEntries(names.map((name, i) => [name, rise(start + i * step, up, down, round(SAG[sag] * PLANKS[name]))]));
}

const UNDO_FRAMES = [
  { frame: 'from', from: 0, to: 50 },
  { frame: 'mend', from: 50, to: 250 },
  { frame: 'to', from: 250, to: 360 },
];

/** An Undo, 360 ms, from one stage to the same one or the one below. */
function undoTracks(from, to) {
  const [hx, hy] = HIPS[from];
  const hop = (late) => ({ keys: [[50 + late, {}], [130 + late, { y: -8 }, 'out'], [210 + late, {}, 'in']] });
  return {
    // Slot tracks: these move or fade a whole slot. `bridge` is the deck, planks, rail, glow and hole.
    bridge: { keys: [[0, {}], [90, { y: -3 }, 'out'], [180, { y: 1 }, 'in'], [250, { y: 2 }], [300, { y: -1 }, 'out'], [360, {}, 'in']] },
    tint: { keys: [[0, {}], [180, { o: 0 }]] },
    glow: { keys: [[0, { o: 0 }], [40, {}, 'out'], [130, {}], [250, { o: 0 }]] },
    // Part tracks, by data-move.
    ...planks(returning(from, to), to, 50, 14, 80, 35),
    wreckL: { pivot: [76, 149], keys: [[0, {}], [90, { r: -26 }], [160, { r: -36, o: 0 }, 'out']] },
    wreckR: { pivot: [298, 149], keys: [[0, {}], [90, { r: 26 }], [160, { r: 36, o: 0 }, 'out']] },
    // A broken plank drops away as the new one comes.
    ...(from === 'uneasy' && to === 'calm' && { dangle: { keys: [[50, {}], [150, { y: 18, o: 0 }, 'in']] } }),
    ...(from === 'danger' && to === 'uneasy' && { dangle2: { keys: [[50, {}], [150, { y: 18, o: 0 }, 'in']] } }),
    sparksA: { keys: [[60, { y: 4, o: 0 }], [110, {}, 'out'], [160, { y: -2 }], [230, { y: -5, o: 0 }]] },
    sparksB: { keys: [[120, { y: 4, o: 0 }], [170, {}, 'out'], [220, { y: -2 }], [300, { y: -5, o: 0 }]] },
    hero: {
      keys: [
        [0, {}],
        [50, { y: -5 }, 'in'],
        [50, { x: hx - HOP[0], y: hy - 5 - HOP[1] }],
        [140, { y: -14 }, 'out'],
        [250, { x: HIPS[to][0] - HOP[0], y: 2 }, 'in'],
        [250, { y: 2 }],
        [300, { y: -1 }, 'out'],
        [360, {}, 'in'],
      ],
    },
    // The goat jerks his head back, spits the rope out, gapes, then bites again.
    gHead: { pivot: NECK, keys: [[50, {}], [95, { r: -26 }, 'out'], [180, { r: -20 }], [250, { r: -14 }], [320, { r: 4 }, 'in'], [360, {}, 'out']] },
    jaw: { pivot: CHIN, keys: [[50, {}], [75, { r: 16 }, 'out'], [180, { r: 12 }], [250, {}]] },
    tail: { pivot: RUMP, keys: [[50, {}], [100, { r: 22 }, 'out'], [160, { r: -8 }], [220, { r: 14 }], [300, {}]] },
    spit: spit(60),
    palA: hop(0),
    palB: hop(20),
    palC: hop(40),
  };
}

const winFrames = (from) =>
  from === 'lastLife'
    ? [
        { frame: 'from', from: 0, to: 30 },
        { frame: 'mend', from: 30, to: 190 },
        { frame: 'run', from: 190, to: 380 },
        { frame: 'leap', from: 380, to: 680 },
        { frame: 'kneel', from: 680, to: 1100 },
      ]
    : [
        { frame: 'from', from: 0, to: 60 },
        { frame: 'run', from: 60, to: 380 },
        { frame: 'leap', from: 380, to: 680 },
        { frame: 'kneel', from: 680, to: 1100 },
      ];

/** The run: where he is as each foot lands. In between he is 4 higher, half way on. */
function run(steps) {
  const keys = [];
  steps.forEach(([at, x, y], i) => {
    if (i) keys.push([(steps[i - 1][0] + at) / 2, { x: (steps[i - 1][1] + x) / 2, y: round((steps[i - 1][2] + y) / 2 - 4), r: 3 }]);
    keys.push([at, { x, y, r: i ? 3 : 0 }]);
  });
  return keys;
}

/** A limb that swings from where it is drawn to its other end and back, once a stride. */
const stride = (pivot, r, times) => ({ pivot, keys: times.map((at, i) => [at, i % 2 ? { r } : {}]) });

/** A friend hops along to make room, then on the spot, and is caught in the air at the end. */
function cheer(late, x, end) {
  return {
    keys: [
      [60 + late, {}],
      [150 + late, { y: -9 }, 'out'],
      [240 + late, {}, 'in'],
      [340 + late, { x: round(x * 0.3), y: -8 }, 'out'],
      [440 + late, { x: round(x * 0.6) }, 'in'],
      [530 + late, { x: round(x * 0.8), y: -8 }, 'out'],
      [620 + late, { x }, 'in'],
      [720 + late, { x, y: -12 }, 'out'],
      [820 + late, { x }, 'in'],
      [910 + late, { x, y: -10 }, 'out'],
      [1000 + late, { x }, 'in'],
      [1100, { x, y: end }, 'out'],
    ],
  };
}

const kick = (at, x, y, r) => ({
  keys: [
    [at, { x, y, o: 0 }],
    [at + 20, { x: x - 1, y: y - 8, r: r * 0.1 }, 'out'],
    [at + 150, { x: x - 6, y: y - 32, r: r * 0.45 }, 'out'],
    [at + 330, { x: x - 14, y: y + 6, r: r * 0.85 }, 'in'],
    [at + 400, { x: x - 17, y: y + 30, r, o: 0 }],
  ],
});

/**
 * Tyohar's fireworks (TyoharFireworks), sped up to fit: a rocket climbs, bursts, and its sparks fly out, droop and
 * twinkle out. Each is a flipbook, FLIP_MS a picture; the last picture of 2 and 3 stays. `pictures` are Tyohar's frame numbers.
 */
const FLIP_MS = 80;
const FIREWORKS = [
  { kind: 'peony', x: 188, y: 84, at: 400, pictures: [1, 3, 5, 8, 11, 14, 17, 20] },
  { kind: 'willow', x: 98, y: 82, at: 540, pictures: [1, 4, 7, 11, 15, 19, 23] },
  { kind: 'crackle', x: 258, y: 86, at: 680, pictures: [1, 4, 8, 13, 17] },
];

function firework({ at, pictures }, i) {
  const n = i + 1;
  const tracks = {
    [`rocket${n}`]: { keys: [[at - 200, { y: 70, o: 0 }], [at - 200, { y: 70 }], [at, {}, 'out'], [at, { o: 0 }]] },
  };
  pictures.forEach((_, p) => {
    const from = at + p * FLIP_MS;
    const end = from + FLIP_MS;
    tracks[`fw${n}p${p + 1}`] = { keys: [[0, { o: 0 }], [from, {}, 'step'], ...(p === pictures.length - 1 && i > 0 ? [] : [[end, { o: 0 }, 'step']])] };
  });
  return tracks;
}

const petal = (at, x) => ({
  keys: [[at, { y: -34, o: 0 }], [at + 80, { x, y: -26 }], [at + 200, { x: -x, y: -14 }], [1100, {}]],
});

/** A solved word, 1100 ms, from any stage. */
function winTracks(from) {
  const last = from === 'lastLife';
  const [hx, hy] = HIPS[from];
  const start = last ? 190 : 60;
  // He is pulled free in danger, and crouches to push off in calm and uneasy.
  const ready = from === 'danger' ? { y: -6 } : { x: -2, y: 3 };
  const first = last ? [-1, 1] : [hx + (ready.x ?? 0) - RUN[0], hy + ready.y - RUN[1]];
  /** When the stage picture goes. */
  const start0 = last ? 30 : 60;
  const steps = last ? [190, 285, 380] : [60, 140, 220, 300, 380];
  return {
    // Slot tracks.
    bridge: {
      keys: [
        ...(last
          ? [[0, {}], [80, { y: -3 }, 'out'], [150, { y: 1 }, 'in'], [190, { y: 2 }], [235, { y: -0.5 }], [285, { y: 1.5 }], [330, { y: -0.5 }]]
          : [[0, {}], [60, { y: 1.5 }], [100, { y: -0.5 }], [140, { y: 1.5 }], [180, { y: -0.5 }], [220, { y: 1.5 }], [260, { y: -0.5 }], [300, { y: 1.5 }], [340, {}]]),
        // It dips as he pushes off, springs up and settles.
        [380, { y: 3 }, 'in'],
        [460, { y: -2 }, 'out'],
        [550, { y: 1.5 }],
        [640, {}],
      ],
    },
    ...(last && {
      tint: { keys: [[0, {}], [190, { o: 0 }]] },
      glow: { keys: [[0, { o: 0 }], [30, {}, 'out'], [100, {}], [200, { o: 0 }]] },
      ...planks(Object.keys(PLANKS), 'calm', 30, 8, 66, 30),
      wreckL: { pivot: [76, 149], keys: [[0, {}], [60, { r: -26 }], [110, { r: -36, o: 0 }, 'out']] },
      wreckR: { pivot: [298, 149], keys: [[0, {}], [60, { r: 26 }], [110, { r: 36, o: 0 }, 'out']] },
      sparksA: { keys: [[40, { y: 4, o: 0 }], [80, {}, 'out'], [120, { y: -2 }], [180, { y: -5, o: 0 }]] },
      sparksB: { keys: [[90, { y: 4, o: 0 }], [130, {}, 'out'], [170, { y: -2 }], [240, { y: -5, o: 0 }]] },
    }),
    // Part tracks.
    hero: {
      pivot: [187, 138],
      keys: [
        [0, {}],
        ...(last
          ? [[30, { y: -4 }, 'in'], [30, { x: hx - HOP[0], y: hy - 4 - HOP[1] }], [110, { y: -14 }, 'out'], [190, { y: 2 }, 'in']]
          : [[60, ready, 'out']]),
        ...run(last ? [[190, ...first], [285, 28, 0], [380, 58, -1]] : [[60, ...first], [140, 9, 1], [220, 24, 0], [300, 41, -2], [380, 58, -1]]),
        // A thrown arc: across at a steady speed, up then down.
        [380, { x: 58, y: 7, r: -8 }],
        [430, { x: 68, y: -5, r: -5 }],
        [480, { x: 79, y: -12, r: -2 }],
        [530, { x: 89, y: -15, r: 0 }],
        [580, { x: 99, y: -14, r: 3 }],
        [630, { x: 110, y: -9, r: 6 }],
        [680, { x: 120, y: 0, r: 9 }],
        // Lands on his knees on the last plank and slides onto land.
        [680, { x: -12, y: -1 }],
        [730, { x: -7, y: 1 }],
        [880, {}, 'out'],
        [960, { y: -4 }, 'out'],
        [1040, {}, 'in'],
      ],
    },
    legF: stride([187, 140], 75, steps),
    legB: stride([187, 140], -75, steps),
    armF: stride([196, 109], 95, steps),
    armB: stride([196, 109], -95, steps),
    leapLegF: { pivot: [187, 132], keys: [[380, { r: 20 }], [470, {}, 'out'], [600, {}], [680, { r: 22 }]] },
    leapLegB: { pivot: [187, 132], keys: [[380, { r: -34 }], [470, {}, 'out'], [600, {}], [680, { r: -26 }]] },
    leapArmF: { pivot: [196, 109], keys: [[380, { r: 45 }], [490, {}, 'out'], [680, { r: -8 }]] },
    leapArmB: { pivot: [196, 109], keys: [[380, { r: -45 }], [490, {}, 'out'], [680, { r: 8 }]] },
    // Fists up, then two pumps.
    cheerR: { pivot: [320, 111], keys: [[680, { r: 40 }], [780, { r: -4 }, 'out'], [870, { r: 14 }], [960, { r: -10 }], [1040, { r: 8 }], [1100, { r: -6 }]] },
    cheerL: { pivot: [320, 111], keys: [[680, { r: -40 }], [780, { r: 4 }, 'out'], [870, { r: -14 }], [960, { r: 10 }], [1040, { r: -8 }], [1100, { r: 6 }]] },
    // The goat spits the rope out and gapes after him, then nods along to the party. His feet stay put.
    gHead: {
      pivot: NECK,
      keys: [[start0, {}], [start0 + 45, { r: -26 }, 'out'], [380, { r: -16 }], [530, { r: -24 }], [720, { r: -16 }], [790, { r: -32 }, 'out'], [870, { r: -12 }, 'in'], [950, { r: -30 }, 'out'], [1030, { r: -12 }, 'in'], [1100, { r: -20 }, 'out']],
    },
    jaw: { pivot: CHIN, keys: [[start0, {}], [start0 + 25, { r: 16 }, 'out'], [530, { r: 12 }], [720, { r: 4 }], [790, { r: 16 }], [870, { r: 2 }], [950, { r: 16 }], [1030, { r: 2 }], [1100, { r: 10 }]] },
    tail: { pivot: RUMP, keys: [[start0, {}], [start0 + 50, { r: 22 }, 'out'], [start0 + 120, {}], [700, {}], [770, { r: 20 }], [840, { r: -10 }], [910, { r: 20 }], [980, { r: -10 }], [1050, { r: 20 }], [1100, { r: 6 }]] },
    spit: spit(start0 + 10),
    palA: cheer(0, 28, -6),
    palB: cheer(35, 15, -3),
    palC: cheer(70, 8, -8),
    // Loose planks fly up behind his heels. Not from the last life: that bridge has just been mended.
    ...(!last && { kick1: kick(start + 70, 184, 158, -260), kick2: kick(start + 150, 203, 158, 300), kick3: kick(start + 230, 224, 158, -280) }),
    ...Object.assign({}, ...FIREWORKS.map(firework)),
    petals1: petal(640, 3),
    petals2: petal(680, -3),
    petals3: petal(720, 3),
    petals4: petal(760, -3),
  };
}

module.exports = { HIPS, SAG, FLIP_MS, FIREWORKS, PLANKS, UNDO_FRAMES, returning, undoTracks, winFrames, winTracks };
