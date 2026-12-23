/**
 * Safar's Undo (#216): the bridge mends over `reliefMs` on the frame player, from the stage the Undo started at
 * to the one it won back. The rope glows, planks rise onto it, he hops and, from the last life, the goat spits
 * the rope out. The numbers are those of design/source/SafarUndoWin.tracks.js, which a test holds them to. Nothing is scaled.
 * It doesn't play under reduce motion: the stage player's own fade leaves what stays the same solid.
 */
import { useState, type ComponentType, type ReactNode } from 'react';

import { MOTION, SAFAR_UNDO_BEAT } from '@/themes/motion';

import { framesOf, useFrames, type FrameBeat } from '../hero/frames';
import type { Drawn } from '../hero/stages';
import { inTrack, type Track } from '../hero/tracks';
import { Still, type MoveProps, type SceneMove } from '../move';
import * as P from '../ported';

type Point = readonly [number, number];

/** The hero's hips as drawn in each stage still, and in the mending hop. */
export const HIPS: Record<Drawn, Point> = { calm: [186, 136], uneasy: [186, 140], danger: [187, 142], lastLife: [181, 166] };
const HOP: Point = [186, 139];
/** Where the goat's neck, jaw and tail join it, in its own coordinates. */
export const NECK: Point = [10, -19];
/** In the head's own coordinates. */
export const CHIN: Point = [5, 6];
export const RUMP: Point = [-13, -23];

/** The planks are drawn on danger's rope. The calm and uneasy ropes hang lower, by this much at the middle. */
const SAG: Record<Drawn, number> = { calm: 1, uneasy: 2.5, danger: 0, lastLife: 0 };
/** Each plank group: how far it is towards the middle of the rope (1), so how much of the sag it takes. */
export const PLANKS: Readonly<Record<string, number>> = { p1: 0.13, p2: 0.36, p3: 0.56, p4: 0.72, p5: 0.84, p6: 0.93, p7: 0.98, p8: 1, p9: 0.98 };

/**
 * The planks that come back, from the cliffs inwards: pairs, so none lands in danger's gap while the floor stays
 * snapped. An Undo that keeps the stage brings one pair.
 */
function returning(from: Drawn, to: Drawn): string[] {
  if (to === 'danger' || to === 'lastLife') return from === to ? ['p2'] : ['p1', 'p2'];
  if (from === to) return ['p4'];
  if (from === 'uneasy') return ['p5'];
  const back = ['p3', 'p4', ...(to === 'calm' ? ['p5'] : []), 'p6', 'p7', 'p8', 'p9'];
  return from === 'lastLife' ? ['p1', 'p2', ...back] : back;
}

const round = (n: number) => Math.round(n * 10) / 10;

/**
 * The planks `names` as they come back onto the rope of stage `to`: up out of the gorge as they fade in, a
 * little too high, then down. Each starts `step` ms after the one before.
 */
export function risingPlanks(names: readonly string[], to: Drawn, start: number, step: number, up: number, down: number) {
  return Object.fromEntries(
    names.map((name, i): [string, Track] => {
      const at = start + i * step;
      const seat = round(SAG[to] * PLANKS[name]);
      return [name, { keys: [[at, { y: 30, o: 0 }], [at + up, { y: round(seat - 5) }, 'out'], [at + up + down, { y: seat }, 'in']] }];
    }),
  );
}

/** The rope he spits out: out of his mouth, over the edge and down into the gorge. */
export const spit = (at: number): Track => ({
  pivot: [66, 118],
  keys: [
    [0, { o: 0 }],
    [at, {}, 'step'],
    [at + 70, { x: 10, y: -9, r: 70 }, 'out'],
    [at + 190, { x: 25, y: 30, r: 210 }, 'in'],
    [at + 240, { x: 30, y: 58, r: 270, o: 0 }],
  ],
});

const hop = (late: number): Track => ({ keys: [[50 + late, {}], [130 + late, { y: -8 }, 'out'], [210 + late, {}, 'in']] });
const drop: Track = { keys: [[50, {}], [150, { y: 18, o: 0 }, 'in']] };
/** A hanging half of the deck swings up and goes, `turn` 1 or -1. */
export const wreck = (pivot: Point, turn: number, half: number, gone: number): Track => ({
  pivot,
  keys: [[0, {}], [half, { r: 26 * turn }], [gone, { r: 36 * turn, o: 0 }, 'out']],
});

/** Only on the last life has the goat the rope: its head goes back and it spits it out. */
const SPITTING: Record<string, Track> = {
  gHead: { pivot: NECK, keys: [[50, {}], [50, { r: 24 }], [95, { r: -8 }, 'out'], [180, { r: -4 }], [250, {}, 'in']] },
  jaw: { pivot: CHIN, keys: [[50, {}], [75, { r: 16 }, 'out'], [180, { r: 12 }], [250, {}]] },
  spit: spit(60),
};
/** From danger its head goes back down to the grass. */
const GRAZING: Record<string, Track> = {
  gHead: { pivot: NECK, keys: [[50, {}], [50, { r: -34 }], [230, { r: 3 }, 'in'], [300, {}, 'out']] },
};

/** Keyed by the art's `data-move` names, and `bridge`, `tint` and `glow` for whole slots. */
export function undoTracks(from: Drawn, to: Drawn): Record<string, Track> {
  const [hx, hy] = HIPS[from];
  const tracks: Record<string, Track> = {
    // The deck, planks, rail and glow.
    bridge: { keys: [[0, {}], [90, { y: -3 }, 'out'], [180, { y: 1 }, 'in'], [250, { y: 2 }], [300, { y: -1 }, 'out'], [360, {}, 'in']] },
    tint: { keys: [[0, {}], [180, { o: 0 }]] },
    glow: { keys: [[0, { o: 0 }], [40, {}, 'out'], [130, {}], [250, { o: 0 }]] },
    wreckL: wreck([76, 149], -1, 90, 160),
    wreckR: wreck([298, 149], 1, 90, 160),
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
    ...(from === 'lastLife' && SPITTING),
    ...(from === 'danger' && to !== 'danger' && GRAZING),
    tail: { pivot: RUMP, keys: [[50, {}], [100, { r: 22 }, 'out'], [160, { r: -8 }], [220, { r: 14 }], [300, {}]] },
    palA: hop(0),
    palB: hop(20),
    palC: hop(40),
  };
  Object.assign(tracks, risingPlanks(returning(from, to), to, 50, 14, 80, 35));
  // A broken plank drops away as the new one comes.
  if (from === 'uneasy' && to === 'calm') tracks.dangle = drop;
  if (from === 'danger' && (to === 'uneasy' || to === 'calm')) {
    tracks.dangle = tracks.dangle2 = drop;
    // The torn rope ends and danger's own loose plank fade as the new planks land, before the deck is swapped.
    tracks.torn = { keys: [[130, {}], [230, { o: 0 }]] };
  }
  return tracks;
}

type StillSlot = 'tint' | 'friends' | 'deck' | 'wreckL' | 'wreckR' | 'rail' | 'goat' | 'goatHead' | 'hero' | 'effects';
export type Stills = Record<Drawn, Partial<Record<StillSlot, ComponentType<MoveProps>>>>;
type Frame = (typeof SAFAR_UNDO_BEAT)[number]['frame'];
type Slot = StillSlot | 'glow' | 'planks' | 'spit' | 'sparks';

export const GLOW: Record<Drawn, ComponentType<MoveProps> | undefined> = {
  calm: P.SafarGlowCalmGlowScene,
  uneasy: P.SafarGlowUneasyGlowScene,
  danger: P.SafarGlowDangerGlowScene,
  // No Undo ends on the last life: it always leaves two lives or more.
  lastLife: undefined,
};

/** Draws the parts no track moves, and leaves out the planks that aren't coming back. */
const Mending: SceneMove = ({ name, children }) => (/^p\d$/.test(name) ? null : <>{children}</>);

/** The whole rope, under a deck whose floor is still snapped. */
function overRope(Deck: ComponentType<MoveProps>) {
  return function OverRope({ Move = Still }: MoveProps) {
    return (
      <>
        <P.SafarRepairRopeScene />
        <Deck Move={Move} />
      </>
    );
  };
}

/** A deck as it stands, past the tracks that drop the old one's loose planks. */
function asDrawn(Deck: ComponentType<MoveProps>) {
  return function AsDrawn() {
    return <Deck />;
  };
}

/** Moves with the bridge as it lifts and settles. */
export const onBridge = (Art: ComponentType<MoveProps> | undefined) => Art && inTrack('bridge', Art);

/** The deck while the bridge mends: the old one, over the whole rope where the floor was snapped and is mended. */
function mendingDeck(stills: Stills, from: Drawn, to: Drawn) {
  if (from === 'lastLife') return to === 'danger' ? P.SafarRepairRopeSnappedScene : P.SafarRepairRopeScene;
  const { deck } = stills[from];
  return from === 'danger' && to !== 'danger' ? deck && overRope(deck) : deck;
}

function undoBeat(stills: Stills, from: Drawn, to: Drawn): FrameBeat<Frame, Slot> {
  const stage = (s: Drawn) => {
    const { deck, rail, friends, goatHead, hero, effects } = stills[s];
    return { deck: onBridge(deck), rail: onBridge(rail), friends, goatHead, hero, effects };
  };
  const old = stage(from);
  const next = stage(to);
  const glow = onBridge(GLOW[to] && inTrack('glow', GLOW[to]));
  const { tint, wreckL, wreckR, goat } = stills[from];
  return {
    id: 'safar-undo',
    frames: framesOf<Frame>(SAFAR_UNDO_BEAT),
    art: {
      from: old,
      mend: {
        deck: onBridge(mendingDeck(stills, from, to)),
        rail: next.rail,
        planks: onBridge(P.SafarRepairPlanksScene),
        friends: P.SafarRepairFriendsScene,
        // Only from the last life is it a head of its own: it has the rope to spit out.
        goatHead: from === 'lastLife' ? P.SafarRepairGoatHeadScene : next.goatHead,
        hero: P.SafarRepairHeroScene,
      },
      to: { ...next, deck: onBridge(stills[to].deck && asDrawn(stills[to].deck)) },
    },
    // On through the beat, shown and hidden by their tracks alone. The goat's body is one picture.
    cast: {
      tint: tint && inTrack('tint', tint),
      wreckL,
      wreckR,
      glow,
      goat,
      // With no track to hide it, the rope would hang there through any other Undo.
      spit: from === 'lastLife' ? P.SafarRepairSpitScene : undefined,
      sparks: P.SafarRepairSparksScene,
    },
    tracks: undoTracks(from, to),
    ms: MOTION.reliefMs,
    holdMs: 0,
    Move: Mending,
  };
}

interface SafarUndoProps {
  stills: Stills;
  from: Drawn;
  to: Drawn;
  /** The stages' prayer flags, which hang between the sky's tint and the ropes. */
  flags: ReactNode;
}

/** Plays once as it mounts. */
export function SafarUndo({ stills, from, to, flags }: SafarUndoProps) {
  const [beat] = useState(() => undoBeat(stills, from, to));
  const slot = useFrames(beat, true, false);
  return (
    <>
      {slot('tint')}
      {flags}
      {slot('deck')}
      {slot('wreckL')}
      {slot('wreckR')}
      {slot('rail')}
      {slot('glow')}
      {slot('planks')}
      <P.SafarCalmPostsScene />
      {slot('friends')}
      {slot('goat')}
      {slot('goatHead')}
      {slot('spit')}
      {slot('hero')}
      {slot('sparks')}
      {slot('effects')}
    </>
  );
}
