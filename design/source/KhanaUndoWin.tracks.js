/**
 * The exact movement of Khana's Undo and win (#250). KhanaUndoWin is drawn from these numbers, so copy them as
 * they are. All times are as played, not on an old clock: SlowerScenes.md does not apply.
 *
 * Keys are those of SafarUndoWin.tracks.js: [at ms, { x, y, r, o }, ease]. A pose is relative to the art as drawn;
 * what is left out is 0 (opacity 1). The ease is how the part gets to that key: steadily, 'in' (speeds up), 'out'
 * (slows down), 'inOut' or 'step' (a jump at that time). x and y are scene units, r degrees about `pivot`. A part is
 * hidden or shown by its own keys, and a table lists only the parts it uses. There is no scale anywhere.
 *
 * Art: names ending in Before or After, and `tint`, wrap a whole part of the old or new stage's still
 * (KhanaCalm, KhanaUneasy, KhanaDanger, KhanaLastLife). `floorLadle` is the last life's and `thali` is calm's.
 * Everything else is new art, in KhanaUndoWinArt, drawn at rest. The backdrop and kitchen clock never stop.
 * `ORDER` is the drawing order, from the back.
 */
const UNDO_MS = 600;
const WIN_MS = 2400;

const STAGES = ['calm', 'uneasy', 'danger', 'lastLife'];
/** How each still tilts the cooker, and where its hips are. */
const TILT = { calm: 0, uneasy: -1.5, danger: -3, lastLife: -4 };
const HIPS = { calm: 166, uneasy: 160, danger: 147, lastLife: 124 };
/** The parts of a stage that calm down with the cooker. */
const FUSS = ['splats', 'steam', 'dal', 'effects'];
const BASE = [246, 137];
/** When the Undo changes his picture. */
const CUT = 260;

const fade = (keys) => ({ keys: keys.map(([at, o, ease]) => [at, { o }, ease]) });
const goes = (from, to) => fade([[0, 1], [from, 1], [to, 0]]);
const comes = (from, to) => fade([[0, 0], [from, 0], [to, 1]]);
const isOn = (at) => fade([[0, 0], [at, 1, 'step']]);
const isOff = (at) => fade([[0, 1], [at, 0, 'step']]);
const onFor = (at, end) => fade([[0, 0], [at, 1, 'step'], [end, 0, 'step']]);

/** The old cooker settles level as it cools away. The calmer one is already there, under it. */
const settles = (from, to, start, end) => ({
  pivot: BASE,
  keys: [[0, {}], [start, {}], [end, { r: TILT[to] - TILT[from], o: 0 }, 'inOut']],
});

/** Two puffs out of the whistle: up, and gone. */
const hiss = (at, up) => ({
  keys: [[0, { o: 0 }], [at, { y: 12, o: 0 }, 'step'], [at + up * 0.3, { y: 6 }, 'out'], [at + up, { y: -10, o: 0 }, 'out']],
});

/** Back off his arm and onto its hook, where it swings once. */
const thaliHome = (from, start, end) => ({
  pivot: [124, 73],
  keys: [
    [0, { o: 0 }],
    [start, { x: HIPS[from] - 83, y: 30 }, 'step'],
    [(start + end) / 2, { x: (HIPS[from] - 83) / 2, y: 4 }, 'out'],
    [end, {}, 'in'],
    [end + 70, { r: 5 }, 'out'],
    [end + 170, {}, 'inOut'],
  ],
});

/** An Undo, from one stage to the same one or the one below. Keys stay live. */
function undoTracks(from, to) {
  // The same stage: only the whistle lets go.
  const relief = { hissA: hiss(40, 400), hissB: hiss(170, 430) };
  if (from === to) return relief;
  const half = (HIPS[to] - HIPS[from]) / 2;
  return {
    ...relief,
    ...(from === 'lastLife' && {
      tint: goes(60, 500),
      // Up off the floor and into his hand.
      floorLadle: {
        pivot: [66, 182],
        keys: [[0, {}], [40, {}], [170, { x: 32, y: -98, r: 22 }, 'out'], [CUT, { x: 66 - half, y: -92, r: 46 }, 'in'], [CUT, { x: 66 - half, y: -92, r: 46, o: 0 }, 'step']],
      },
    }),
    ...(from === 'danger' && { thali: thaliHome('danger', CUT, 430) }),
    ...Object.fromEntries(FUSS.flatMap((part) => [[`${part}Before`, goes(60, 360)], [`${part}After`, comes(300, 560)]])),
    flamesBefore: goes(120, 400),
    flamesAfter: comes(120, 300),
    cookerBefore: settles(from, to, 80, 480),
    cookerAfter: isOn(80),
    catBefore: isOff(300),
    catAfter: isOn(300),
    // One easy step: a cut half way, never two of him.
    heroBefore: { keys: [[0, {}], [80, {}], [CUT, { x: half, y: -4 }, 'in'], [CUT, { x: half, y: -4, o: 0 }, 'step']] },
    heroAfter: { keys: [[0, { o: 0 }], [CUT, { x: -half, y: -4 }, 'step'], [460, {}, 'out']] },
  };
}

/** From where he stands in each still to the hob: longer the further he is. */
const HOP_END = { calm: 420, uneasy: 440, danger: 460, lastLife: 480 };

/** A solved word, from any stage. From 480 on it is the same for all of them. */
function winTracks(from) {
  const land = HOP_END[from];
  const back = HIPS[from] - 192;
  return {
    // The stage gives way.
    ...(from === 'lastLife' && {
      tint: goes(480, 1000),
      floorLadle: {
        pivot: [66, 182],
        keys: [[0, {}], [80, {}], [260, { x: 66, y: -104, r: 30 }, 'out'], [land, { x: 114, y: -74, r: 58 }, 'in'], [land + 1, { x: 114, y: -74, r: 58, o: 0 }, 'step']],
      },
      hobLadle: isOn(land),
    }),
    ...((from === 'danger' || from === 'lastLife') && { thali: thaliHome(from, 120, land) }),
    ...Object.fromEntries(FUSS.map((part) => [`${part}Before`, goes(540, 900)])),
    // One twist of the knob, and the fire is out.
    flamesBefore: goes(540, 700),
    knobOff: isOn(560),
    cookerBefore: settles(from, 'calm', 560, 940),
    cookerCalm: onFor(560, 1000),
    hissA: hiss(600, 480),
    hissB: hiss(760, 480),
    // He draws the lid down on its edge; it stands against the pot.
    potOpen: isOn(1000),
    potSteamA: { keys: [[0, { o: 0 }], [1060, { y: 8, o: 0 }], [1360, {}, 'out']] },
    potSteamB: { keys: [[0, { o: 0 }], [1200, { y: 8, o: 0 }], [1500, {}, 'out']] },
    lidOff: { pivot: [225, 150], keys: [[0, { o: 0 }], [1000, { x: 16, y: -53, r: 74 }, 'step'], [1130, { x: 15, y: -25, r: 42 }, 'in'], [1270, {}, 'out']] },
    // To the hob, and the knob.
    heroBefore: isOff(120),
    heroHob: {
      keys: [
        [0, { o: 0 }],
        [120, { x: back }, 'step'],
        [(120 + land) / 2, { x: back / 2, y: -9 }, 'out'],
        [land, {}, 'in'],
        [1000, { o: 0 }, 'step'],
      ],
    },
    armKnob: { pivot: [199, 117], keys: [[0, {}], [land, { r: -10 }], [540, {}, 'inOut'], [620, { r: 5 }, 'out'], [760, {}, 'inOut']] },
    // He serves: off with the lid, in with the ladle, out over the katori.
    heroServe: { keys: [[0, { o: 0 }], [1000, {}, 'step'], [1700, { o: 0 }, 'step']] },
    armLid: { pivot: [196, 115], keys: [[0, {}], [1000, { r: -72 }, 'step'], [1130, { r: -36 }, 'in'], [1270, {}, 'out'], [1300, { o: 0 }, 'step']] },
    armKatori: { keys: [[0, { o: 0 }], [1300, { y: 8 }, 'step'], [1400, {}, 'out']] },
    armDip: { pivot: [196, 115], keys: [[0, {}], [1000, { r: -8 }, 'step'], [1270, { r: -8 }], [1360, { r: 4 }, 'in'], [1440, { r: -6 }, 'out'], [1441, { o: 0 }, 'step']] },
    armPour: { pivot: [196, 115], keys: [[0, { o: 0 }], [1441, { r: -14 }, 'step'], [1520, {}, 'out']] },
    pour: fade([[0, 0], [1500, 0], [1530, 1], [1640, 1], [1680, 0]]),
    katoriDal: isOn(1560),
    // Back to the middle in two small steps, a katori to the cat on the way.
    heroEat: {
      keys: [
        [0, { o: 0 }],
        [1700, { x: 38 }, 'step'],
        [1780, { x: 28, y: -4 }, 'out'],
        [1860, { x: 18 }, 'in'],
        [1940, { x: 8, y: -4 }, 'out'],
        [2020, {}, 'in'],
      ],
    },
    armSip: { keys: [[0, {}], [1700, { y: 6 }], [2020, { y: 6 }], [2110, {}, 'out'], [2260, {}], [2261, { o: 0 }, 'step']] },
    armBelly: isOn(2261),
    ladleRest: isOn(2261),
    catKatori: { keys: [[0, { o: 0 }], [1740, { x: 122, y: 18 }, 'step'], [1880, { x: 58, y: -16 }, 'out'], [2020, {}, 'in']] },
    catBefore: isOff(960),
    // The hiss is over: it sits up, hops for its share, and licks.
    catWait: { keys: [[0, { o: 0 }], [960, {}, 'step'], [1740, {}], [1850, { y: -6 }, 'out'], [1960, {}, 'in'], [2020, { o: 0 }, 'step']] },
    catEat: isOn(2020),
    catEatHead: { pivot: [42, 97], keys: [[0, {}], [2020, { r: 10 }], [2120, { r: 24 }, 'inOut'], [2220, { r: 10 }, 'inOut'], [2310, { r: 24 }, 'inOut'], [2400, {}, 'inOut']] },
  };
}

/** From the back. Before and After of a part share its place, the After under the Before. */
const ORDER = [
  'tint', 'splats', 'cat', 'catWait', 'catEat', 'thali', 'flames', 'knobOff', 'steam', 'dal', 'potSteam', 'cookerCalm', 'cooker',
  'potOpen', 'lidOff', 'hiss', 'effects', 'floorLadle', 'hero', 'heroHob', 'heroServe', 'heroEat', 'catKatori',
];

/** Reduce motion: neither beat plays. The Undo is the plain fade to the calmer still; the win fades to its last frame. */
const REDUCED_FADE_MS = 150;

module.exports = { UNDO_MS, WIN_MS, REDUCED_FADE_MS, STAGES, ORDER, undoTracks, winTracks };
