/**
 * Khana's win (#250): a solved word, from any stage, turns the flame off and serves the dal over `khanaWinBeatMs`,
 * inside the solved pause, on the frame player. The numbers are those of design/source/KhanaUndoWin.tracks.js,
 * which a test holds them to. A word that was already solved shows the end, still, and reduce motion fades to it.
 * All of it stays mounted. Nothing changes size.
 */
import { useState, type ComponentType, type ReactNode } from 'react';

import { MOTION } from '@/themes/motion';

import { useFrames } from '../hero/frames';
import type { Drawn } from '../hero/stages';
import { inTrack, type KeyTrack } from '../hero/tracks';
import type { MoveProps } from '../move';
import * as P from '../ported';
import { beatOf, FUSS, goes, HIPS, hiss, isOff, isOn, onFor, settles, thaliHome, type KhanaStills } from './KhanaUndo';

/** From where he stands in each still to the hob: longer the further he is. */
const HOP_END: Record<Drawn, number> = { calm: 420, uneasy: 440, danger: 460, lastLife: 480 };

/** A solved word, from any stage. From 480 on it is the same for all of them. */
export function winTracks(from: Drawn): Record<string, KeyTrack> {
  const land = HOP_END[from];
  const back = HIPS[from] - 192;
  const tracks: Record<string, KeyTrack> = {
    // The stage gives way.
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
      keys: [[0, { o: 0 }], [120, { x: back }, 'step'], [(120 + land) / 2, { x: back / 2, y: -9 }, 'out'], [land, {}, 'in'], [1000, { o: 0 }, 'step']],
    },
    armKnob: { pivot: [199, 117], keys: [[0, {}], [land, { r: -10 }], [540, {}, 'inOut'], [620, { r: 5 }, 'out'], [760, {}, 'inOut']] },
    // He serves, and takes his time: off with the lid, in with the ladle, out over the katori.
    heroServe: { keys: [[0, { o: 0 }], [1000, {}, 'step'], [1920, { o: 0 }, 'step']] },
    armLid: { pivot: [196, 115], keys: [[0, {}], [1000, { r: -72 }, 'step'], [1130, { r: -36 }, 'in'], [1270, {}, 'out'], [1300, { o: 0 }, 'step']] },
    armKatori: { keys: [[0, { o: 0 }], [1300, { y: 8 }, 'step'], [1400, {}, 'out']] },
    armDip: {
      pivot: [196, 115],
      keys: [[0, {}], [1000, { r: -8 }, 'step'], [1270, { r: -8 }], [1410, { r: 4 }, 'inOut'], [1470, { r: 4 }], [1590, { r: -6 }, 'inOut'], [1591, { o: 0 }, 'step']],
    },
    armPour: { pivot: [196, 115], keys: [[0, { o: 0 }], [1591, { r: -14 }, 'step'], [1680, {}, 'out']] },
    pour: { keys: [[0, { o: 0 }], [1630, { o: 0 }], [1660, { o: 1 }], [1880, { o: 1 }], [1910, { o: 0 }]] },
    katoriDal: isOn(1720),
    // Back to the middle in two small steps, a katori to the cat on the way, and a laugh.
    heroEat: {
      keys: [
        [0, { o: 0 }],
        [1920, { x: 38 }, 'step'],
        [2002, { x: 28, y: -4 }, 'out'],
        [2085, { x: 18 }, 'in'],
        [2168, { x: 8, y: -4 }, 'out'],
        [2250, {}, 'in'],
        [2325, { y: -2 }, 'out'],
        [2400, {}, 'in'],
      ],
    },
    catKatori: { keys: [[0, { o: 0 }], [1930, { x: 122, y: 18 }, 'step'], [2090, { x: 58, y: -16 }, 'out'], [2250, {}, 'in']] },
    catBefore: isOff(960),
    // The hiss is over: it sits up, hops for its share, and licks once.
    catWait: { keys: [[0, { o: 0 }], [960, {}, 'step'], [1930, {}], [2050, { y: -6 }, 'out'], [2170, {}, 'in'], [2250, { o: 0 }, 'step']] },
    catEat: isOn(2250),
    catEatHead: { pivot: [42, 97], keys: [[0, {}], [2250, { r: 6 }], [2320, { r: 24 }, 'inOut'], [2400, {}, 'inOut']] },
  };
  if (from === 'lastLife') {
    tracks.tint = goes(480, 1000);
    tracks.floorLadle = {
      pivot: [66, 182],
      keys: [[0, {}], [80, {}], [260, { x: 66, y: -104, r: 30 }, 'out'], [land, { x: 114, y: -74, r: 58 }, 'in'], [land + 1, { x: 114, y: -74, r: 58, o: 0 }, 'step']],
    };
    tracks.hobLadle = isOn(land);
  }
  if (from === 'danger' || from === 'lastLife') tracks.thali = thaliHome(from, 120, land);
  return tracks;
}

/**
 * In the app a part's own paint beats the one around it, unlike in the mockups. So what fades inside a part that
 * comes and goes (`heroHob`, `heroServe`) is cut to that part's time.
 */
const INSIDE = [
  { only: [120, 1000], parts: ['hobLadle'] },
  { only: [1000, 1920], parts: ['armLid', 'armKatori', 'katoriDal', 'armDip', 'armPour'] },
] as const;

function shownTracks(from: Drawn) {
  const tracks = winTracks(from);
  for (const { only, parts } of INSIDE) {
    for (const name of parts) {
      if (tracks[name]) tracks[name] = { ...tracks[name], only };
    }
  }
  return tracks;
}

/** The stage's parts that the win takes away. */
const OLD = ['splats', 'cat', 'flames', 'steam', 'dal', 'cooker', 'effects', 'hero'] as const;

function winBeat(stills: KhanaStills, from: Drawn) {
  const cast: Partial<Record<string, ComponentType<MoveProps>>> = {
    catWait: P.KhanaWaitCatWaitScene,
    catEat: P.KhanaEatCatEatScene,
    knobOff: P.KhanaHobKnobOffScene,
    potSteam: P.KhanaServePotSteamScene,
    cookerCalm: P.KhanaCooledCookerCalmScene,
    potOpen: P.KhanaServePotOpenScene,
    lidOff: P.KhanaServeLidOffScene,
    hiss: P.KhanaHobHissScene,
    heroHob: P.KhanaHobHeroHobScene,
    heroServe: P.KhanaServeHeroServeScene,
    heroEat: P.KhanaEatHeroEatScene,
    catKatori: P.KhanaEatCatKatoriScene,
  };
  for (const part of OLD) {
    const Art = stills[from][part];
    if (Art) cast[`${part}Before`] = inTrack(`${part}Before`, Art);
  }
  if (from === 'lastLife') Object.assign(cast, { tint: inTrack('tint', stills[from].tint!), floorLadle: stills[from].floorLadle });
  // Off its hook, it flies home.
  if (from === 'danger' || from === 'lastLife') cast.thali = stills.calm.thali;
  return beatOf('khana-win', cast, shownTracks(from), MOTION.khanaWinBeatMs);
}

interface KhanaWinProps {
  stills: KhanaStills;
  from: Drawn;
  animate: boolean;
  reduced: boolean;
  /** The stages' kitchen, which hangs between the sky's tint and the splats. */
  kitchen: ReactNode;
}

/** Plays once as it mounts. */
export function KhanaWin({ stills, from, animate, reduced, kitchen }: KhanaWinProps) {
  const [beat] = useState(() => winBeat(stills, from));
  const slot = useFrames(beat, animate, reduced);
  // Already on its hook, it ends as it began, so it is drawn plain: faded into itself it would look see-through.
  const Thali = from === 'calm' || from === 'uneasy' ? stills[from].thali : undefined;
  return (
    <>
      {slot('tint')}
      {kitchen}
      {slot('splatsBefore')}
      {slot('catBefore')}
      {slot('catWait')}
      {slot('catEat')}
      {Thali ? <Thali /> : slot('thali')}
      {slot('flamesBefore')}
      {slot('knobOff')}
      {slot('steamBefore')}
      {slot('dalBefore')}
      {slot('potSteam')}
      {slot('cookerCalm')}
      {slot('cookerBefore')}
      {slot('potOpen')}
      {slot('lidOff')}
      {slot('hiss')}
      {slot('effectsBefore')}
      {slot('floorLadle')}
      {slot('heroBefore')}
      {slot('heroHob')}
      {slot('heroServe')}
      {slot('heroEat')}
      {slot('catKatori')}
    </>
  );
}
