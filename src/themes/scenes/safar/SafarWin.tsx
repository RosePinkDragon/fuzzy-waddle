/**
 * Safar's win (#217): he gets home over `safarWinBeatMs`, inside the solved pause, on the frame player. From the
 * stage he was in he runs, leaps and knee-slides onto land; from danger and the last life the bridge mends first,
 * so he never runs across the gap (#245). The goat stays on his cliff, the friends hop along and fireworks burst. The numbers are those of
 * design/source/SafarUndoWin.tracks.js, which a test holds them to, moved to the longer beat by
 * `SAFAR_WIN_TIMES` (#236); the fireworks have times of their own. Nothing is scaled. A word that was
 * already solved shows the end, still, and reduce motion fades to it.
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { MOTION, SAFAR_WIN_BEAT, SAFAR_WIN_LAST_LIFE_BEAT, SAFAR_WIN_TIMES } from '@/themes/motion';

import { framesOf, useFrames, type FrameBeat } from '../hero/frames';
import type { Drawn } from '../hero/stages';
import { inTrack, poseOf, Tracked, warpTracks, type Key, type Track } from '../hero/tracks';
import { Still, type MoveProps, type SceneMove } from '../move';
import * as P from '../ported';
import { CHIN, GLOW, HIPS, NECK, onBridge, PLANKS, risingPlanks, RUMP, spit, wreck, type Stills } from './SafarUndo';

type Point = readonly [number, number];

/** The hero's hips as drawn in the mending hop and in the run. */
const HOP: Point = [186, 139];
const RUN: Point = [187, 140];

const round = (n: number) => Math.round(n * 10) / 10;

/** The run: where he is as each foot lands. In between he is 4 higher, half way on. */
function run(steps: readonly (readonly [at: number, x: number, y: number])[]): Key[] {
  const keys: Key[] = [];
  steps.forEach(([at, x, y], i) => {
    if (i) {
      const [was, wasX, wasY] = steps[i - 1];
      keys.push([(was + at) / 2, { x: (wasX + x) / 2, y: round((wasY + y) / 2 - 4), r: 3 }]);
    }
    keys.push([at, { x, y, r: i ? 3 : 0 }]);
  });
  return keys;
}

/** A limb that swings from where it is drawn to its other end and back, once a stride. */
const stride = (pivot: Point, r: number, times: readonly number[]): Track => ({
  pivot,
  keys: times.map((at, i): Key => [at, i % 2 ? { r } : {}]),
});

/** A friend hops along to make room, then on the spot, and is caught in the air at the end. */
const cheer = (late: number, x: number, end: number): Track => ({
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
});

/** A loose plank kicked up behind his heels, from where it lay. */
const kick = (at: number, x: number, y: number, r: number): Track => ({
  keys: [
    [at, { x, y, o: 0 }],
    [at + 20, { x: x - 1, y: y - 8, r: r * 0.1 }, 'out'],
    [at + 150, { x: x - 6, y: y - 32, r: r * 0.45 }, 'out'],
    [at + 330, { x: x - 14, y: y + 6, r: r * 0.85 }, 'in'],
    [at + 400, { x: x - 17, y: y + 30, r, o: 0 }],
  ],
});

/** How long each picture of a firework shows. */
const FLIP_MS = 130;
/** When each firework bursts, and how many pictures it has. The last picture of the second and third stays. */
const FIREWORKS = [
  { at: 1000, pictures: 8 },
  { at: 1400, pictures: 7 },
  { at: 1800, pictures: 5 },
];
/** How long a rocket climbs before its burst. */
const CLIMB_MS = 400;

/** A rocket climbs, and its burst is a flipbook: one picture after another. */
function firework({ at, pictures }: (typeof FIREWORKS)[number], i: number): Record<string, Track> {
  const n = i + 1;
  const tracks: Record<string, Track> = {
    [`rocket${n}`]: { keys: [[at - CLIMB_MS, { y: 70, o: 0 }], [at - CLIMB_MS, { y: 70 }], [at, {}, 'out'], [at, { o: 0 }]] },
  };
  for (let p = 0; p < pictures; p++) {
    const from = at + p * FLIP_MS;
    const stays = p === pictures - 1 && i > 0;
    const keys: Key[] = [[0, { o: 0 }], [from, {}, 'step']];
    tracks[`fw${n}p${p + 1}`] = { keys: stays ? keys : [...keys, [from + FLIP_MS, { o: 0 }, 'step']] };
  }
  return tracks;
}
const FIREWORK_TRACKS: Record<string, Track> = Object.assign({}, ...FIREWORKS.map(firework));

/** The floor is broken in these two, so a win mends it before he runs. */
const isBroken = (from: Drawn) => from === 'danger' || from === 'lastLife';

const petal = (at: number, x: number): Track => ({
  keys: [[at, { y: -34, o: 0 }], [at + 80, { x, y: -26 }], [at + 200, { x: -x, y: -14 }], [1100, {}]],
});

/** Keyed by the art's `data-move` names, and `bridge`, `tint` and `glow` for whole slots. As played. */
export const winTracks = (from: Drawn): Record<string, Track> => ({ ...warpTracks(drawnTracks(from), SAFAR_WIN_TIMES), ...FIREWORK_TRACKS });

/** All but the fireworks, on the tracks file's 1100ms clock. */
function drawnTracks(from: Drawn): Record<string, Track> {
  const last = from === 'lastLife';
  const mends = isBroken(from);
  const [hx, hy] = HIPS[from];
  // He crouches to push off in calm and uneasy.
  const ready = { x: -2, y: 3 };
  const off: Key[] = mends
    ? [[30, { y: -4 }, 'in'], [30, { x: hx - HOP[0], y: hy - 4 - HOP[1] }], [110, { y: -14 }, 'out'], [190, { y: 2 }, 'in']]
    : [[60, ready, 'out']];
  /** When the stage picture goes. */
  const gone = mends ? 30 : 60;
  const steps = mends ? [190, 285, 380] : [60, 140, 220, 300, 380];
  const feet = mends
    ? ([[190, -1, 1], [285, 28, 0], [380, 58, -1]] as const)
    : ([[60, hx + ready.x - RUN[0], hy + ready.y - RUN[1]], [140, 9, 1], [220, 24, 0], [300, 41, -2], [380, 58, -1]] as const);
  const shake: Key[] = mends
    ? [[0, {}], [80, { y: -3 }, 'out'], [150, { y: 1 }, 'in'], [190, { y: 2 }], [235, { y: -0.5 }], [285, { y: 1.5 }], [330, { y: -0.5 }]]
    : [
        [0, {}],
        [60, { y: 1.5 }],
        [100, { y: -0.5 }],
        [140, { y: 1.5 }],
        [180, { y: -0.5 }],
        [220, { y: 1.5 }],
        [260, { y: -0.5 }],
        [300, { y: 1.5 }],
        [340, {}],
      ];
  const tracks: Record<string, Track> = {
    // It dips as he pushes off, springs up and settles.
    bridge: { keys: [...shake, [380, { y: 3 }, 'in'], [460, { y: -2 }, 'out'], [550, { y: 1.5 }], [640, {}]] },
    hero: {
      pivot: [187, 138],
      keys: [
        [0, {}],
        ...off,
        ...run(feet),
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
    // The goat looks up and gapes after him (on the last life he spits the rope out), then nods along to the
    // party. His feet stay put.
    gHead: {
      pivot: NECK,
      keys: [[gone, {}], [gone, { r: 24 }], [gone + 45, { r: -8 }, 'out'], [380, {}], [530, { r: -6 }], [720, {}], [790, { r: -10 }, 'out'], [870, { r: 8 }, 'in'], [950, { r: -8 }, 'out'], [1030, { r: 8 }, 'in'], [1100, {}, 'out']],
    },
    jaw: { pivot: CHIN, keys: [[gone, {}], [gone + 25, { r: 16 }, 'out'], [530, { r: 12 }], [720, { r: 4 }], [790, { r: 16 }], [870, { r: 2 }], [950, { r: 16 }], [1030, { r: 2 }], [1100, { r: 10 }]] },
    tail: { pivot: RUMP, keys: [[gone, {}], [gone + 50, { r: 22 }, 'out'], [gone + 120, {}], [700, {}], [770, { r: 20 }], [840, { r: -10 }], [910, { r: 20 }], [980, { r: -10 }], [1050, { r: 20 }], [1100, { r: 6 }]] },
    palA: cheer(0, 28, -6),
    palB: cheer(35, 15, -3),
    palC: cheer(70, 8, -8),
    petals1: petal(640, 3),
    petals2: petal(680, -3),
    petals3: petal(720, 3),
    petals4: petal(760, -3),
  };
  if (last) {
    Object.assign(tracks, {
      tint: { keys: [[0, {}], [190, { o: 0 }]] },
      wreckL: wreck([76, 149], -1, 60, 110),
      wreckR: wreck([298, 149], 1, 60, 110),
      spit: spit(gone + 10),
    } satisfies Record<string, Track>);
  }
  if (from === 'danger') {
    // The loose planks drop away as the new ones come, and the torn ends fade as they land, before the old deck goes.
    const drop: Track = { keys: [[30, {}], [110, { y: 18, o: 0 }, 'in']] };
    Object.assign(tracks, { dangle: drop, dangle2: drop, torn: { keys: [[96, {}], [170, { o: 0 }]] } satisfies Track });
  }
  if (!mends) {
    // Loose planks fly up behind his heels.
    Object.assign(tracks, {
      kick1: kick(gone + 70, 184, 158, -260),
      kick2: kick(gone + 150, 203, 158, 300),
      kick3: kick(gone + 230, 224, 158, -280),
    });
    return tracks;
  }
  // The bridge is mended first. No planks are kicked off it.
  Object.assign(tracks, risingPlanks(Object.keys(PLANKS), 'calm', 30, 8, 66, 30), {
    glow: { keys: [[0, { o: 0 }], [30, {}, 'out'], [100, {}], [200, { o: 0 }]] },
    sparksA: { keys: [[40, { y: 4, o: 0 }], [80, {}, 'out'], [120, { y: -2 }], [180, { y: -5, o: 0 }]] },
    sparksB: { keys: [[90, { y: 4, o: 0 }], [130, {}, 'out'], [170, { y: -2 }], [240, { y: -5, o: 0 }]] },
  } satisfies Record<string, Track>);
  return tracks;
}

/** When the rockets and pictures on show change. */
const FLIPS = [...new Set(Object.values(FIREWORK_TRACKS).flatMap((t) => ('keys' in t ? t.keys.map(([at]) => at) : [])))].filter((at) => at > 0);

/** The rockets and firework pictures on show at `ms`. */
const onShowAt = (ms: number) => Object.keys(FIREWORK_TRACKS).filter((name) => poseOf(FIREWORK_TRACKS[name], ms).o === 1);

const Playing = createContext(false);
const OnShow = createContext<{ names: readonly string[]; Move: SceneMove }>({ names: [], Move: Still });

/** Draws a rocket or picture only while it shows. A rocket climbs on its track; a picture is a plain cut. */
function Picture({ name, children }: { name: string; children: ReactNode }) {
  const { names, Move } = useContext(OnShow);
  if (!names.includes(name)) return null;
  return name.startsWith('rocket') ? <Move name={name}>{children}</Move> : <>{children}</>;
}

/**
 * The fireworks. Their pictures are by far the most shapes in the beat, so each is mounted only while it
 * shows, on timers that start with the beat's clock. A still shows the ones the beat ends on.
 */
function Fireworks({ Move = Still }: MoveProps) {
  const playing = useContext(Playing);
  const [ms, setMs] = useState(0);
  useEffect(() => {
    if (!playing) return;
    const flips = FLIPS.map((at) => setTimeout(() => setMs(at), at));
    return () => flips.forEach(clearTimeout);
  }, [playing]);
  return (
    <OnShow.Provider value={{ names: onShowAt(playing ? ms : MOTION.safarWinBeatMs), Move }}>
      <P.SafarPartyFireworksScene Move={Picture} />
    </OnShow.Provider>
  );
}

type Frame = (typeof SAFAR_WIN_LAST_LIFE_BEAT)[number]['frame'];
type Slot =
  | 'tint'
  | 'fireworks'
  | 'petals'
  | 'deck'
  | 'oldDeck'
  | 'newDeck'
  | 'wreckL'
  | 'wreckR'
  | 'rail'
  | 'newRail'
  | 'glow'
  | 'planks'
  | 'oldFriends'
  | 'friends'
  | 'goat'
  | 'oldHead'
  | 'goatHead'
  | 'spit'
  | 'kicks'
  | 'hero'
  | 'sparks'
  | 'effects';

/** What comes in as the stage picture goes. Hidden until then, so it is drawn just once. */
const after = (Art: Parameters<typeof inTrack>[1]) => inTrack('after', Art);
const AFTER = {
  fireworks: after(Fireworks),
  friends: after(P.SafarRepairFriendsScene),
  goatHead: after(P.SafarRepairGoatHeadScene),
};
/** From danger and the last life: calm's rail comes with the mend, and calm's deck once the planks are home. */
const MENDED_RAIL = after(onBridge(P.SafarCalmRailScene)!);
const MENDED_DECK = inTrack('landed', onBridge(P.SafarCalmDeckScene)!);

function winBeat(stills: Stills, from: Drawn): FrameBeat<Frame, Slot> {
  const last = from === 'lastLife';
  const mends = isBroken(from);
  const { tint, friends, deck, wreckL, wreckR, rail, goat, goatHead, hero, effects } = stills[from];
  const frames = mends ? SAFAR_WIN_LAST_LIFE_BEAT : SAFAR_WIN_BEAT;
  return {
    id: 'safar-win',
    frames: framesOf<Frame>(frames),
    art: {
      from: { oldFriends: friends, oldHead: goatHead, hero, effects, rail: mends ? onBridge(rail) : undefined },
      mend: {
        deck: onBridge(P.SafarRepairRopeScene),
        planks: onBridge(P.SafarRepairPlanksScene),
        hero: P.SafarRepairHeroScene,
      },
      run: { hero: P.SafarRunHeroScene },
      leap: { hero: P.SafarLeapHeroScene },
      kneel: { hero: P.SafarPartyHeroScene },
    },
    // On through the beat, shown and hidden by their tracks alone.
    cast: {
      ...AFTER,
      goat,
      petals: P.SafarPartyPetalsScene,
      // Danger's floor stays on top of the whole rope until calm's takes over.
      oldDeck: mends && deck ? inTrack('leaving', onBridge(deck)!) : undefined,
      newDeck: mends ? MENDED_DECK : onBridge(deck),
      newRail: mends ? MENDED_RAIL : onBridge(rail),
      ...(last ? { tint: tint && inTrack('tint', tint), wreckL, wreckR, spit: P.SafarRepairSpitScene } : {}),
      ...(mends
        ? { glow: onBridge(inTrack('glow', GLOW.calm!)), sparks: P.SafarRepairSparksScene }
        : { kicks: P.SafarRunKicksScene }),
    },
    tracks: {
      ...winTracks(from),
      ...warpTracks<Track>(
        {
          after: { keys: [[0, { o: 0 }], [mends ? 30 : 60, {}, 'step']] },
          landed: { keys: [[0, { o: 0 }], [190, {}, 'step']] },
          leaving: { keys: [[0, {}], [190, { o: 0 }, 'step']] },
        },
        SAFAR_WIN_TIMES,
      ),
    },
    ms: MOTION.safarWinBeatMs,
    // Under reduce motion nothing holds: the stage fades straight to the last frame.
    holdMs: 0,
    Move: Still,
  };
}

interface SafarWinProps {
  stills: Stills;
  from: Drawn;
  animate: boolean;
  reduced: boolean;
  /** The stages' prayer flags, which hang between the sky's party and the ropes. */
  flags: ReactNode;
}

/** Plays once as it mounts. */
export function SafarWin({ stills, from, animate, reduced, flags }: SafarWinProps) {
  const [beat] = useState(() => winBeat(stills, from));
  const slot = useFrames(beat, animate, reduced);
  const moving = animate && !reduced;
  const { deck: Deck, rail: Rail, goat: Goat } = stills[from];
  // Off a broken floor the bridge ends as it began. With nothing moving it is drawn plain: faded into itself it
  // would look see-through.
  const plain = !moving && !isBroken(from);
  return (
    <Playing.Provider value={moving}>
      {slot('tint')}
      {slot('fireworks')}
      {slot('petals')}
      {flags}
      {slot('deck')}
      {slot('oldDeck')}
      {plain ? Deck && <Deck /> : slot('newDeck')}
      {slot('wreckL')}
      {slot('wreckR')}
      {slot('rail')}
      {plain ? Rail && <Rail /> : slot('newRail')}
      {slot('glow')}
      {slot('planks')}
      <P.SafarCalmPostsScene />
      {slot('oldFriends')}
      {slot('friends')}
      {/* His body is one picture: with nothing moving it is drawn as the beat leaves it, never faded into itself. */}
      {moving
        ? slot('goat')
        : Goat && <Tracked Art={Goat} tracks={beat.tracks!} time={MOTION.safarWinBeatMs} ms={MOTION.safarWinBeatMs} from={0} to={2} Still={Still} />}
      {slot('oldHead')}
      {slot('goatHead')}
      {slot('spit')}
      {slot('kicks')}
      {slot('hero')}
      {slot('sparks')}
      {slot('effects')}
    </Playing.Provider>
  );
}
