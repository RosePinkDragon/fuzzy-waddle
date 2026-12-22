/**
 * Safar's Undo (#216): the bridge mends over `reliefMs` on the frame player, from the stage the Undo started at
 * to the one it won back. The rope glows, planks rise onto it, he hops and the goat spits the rope out. The
 * numbers are those of design/source/SafarUndoWin.tracks.js, which a test holds them to. Nothing is scaled.
 * It doesn't play under reduce motion: the stage player's own fade leaves what stays the same solid.
 */
import { useState, type ComponentType, type ReactNode } from 'react';

import { MOTION, SAFAR_UNDO_BEAT } from '@/themes/motion';

import { framesOf, useFrames, type FrameBeat } from '../hero/frames';
import type { Drawn } from '../hero/stages';
import { inTrack, type Track } from '../hero/tracks';
import type { MoveProps, SceneMove } from '../move';
import * as P from '../ported';

type Point = readonly [number, number];

/** The hero's hips as drawn in each stage still, and in the mending hop. */
export const HIPS: Record<Drawn, Point> = { calm: [186, 136], uneasy: [186, 140], danger: [187, 142], lastLife: [181, 166] };
const HOP: Point = [186, 139];
/** Where the goat's neck, jaw and tail join it, in its own coordinates. */
export const NECK: Point = [11, -22];
export const CHIN: Point = [19, -31];
export const RUMP: Point = [-14, -24];

/** The planks are drawn on danger's rope. The calm and uneasy ropes hang lower, by this much at the middle. */
const SAG: Record<Drawn, number> = { calm: 1, uneasy: 2.5, danger: 0, lastLife: 0 };
/** Each plank group: how far it is towards the middle of the rope (1), so how much of the sag it takes. */
export const PLANKS: Readonly<Record<string, number>> = { p1: 0.13, p2: 0.36, p3: 0.56, p4: 0.72, p5: 0.84, p6: 0.93, p7: 0.98, p8: 1, p9: 0.98 };

/** The planks that come back, from the cliffs inwards. An Undo that keeps the stage brings p4. */
function returning(from: Drawn, to: Drawn): string[] {
  if (from === to) return ['p4'];
  if (from === 'lastLife') return ['p1', 'p2', 'p4', 'p6', 'p7'];
  return from === 'danger' ? ['p3', 'p8', 'p9'] : ['p5'];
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

/** The rope he spits out: up off his teeth, over the edge and down into the gorge. */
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

/** Keyed by the art's `data-move` names, and `bridge`, `tint` and `glow` for whole slots. */
export function undoTracks(from: Drawn, to: Drawn): Record<string, Track> {
  const [hx, hy] = HIPS[from];
  const tracks: Record<string, Track> = {
    // The deck, planks, rail, glow and hole.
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
    // The goat jerks his head back, spits the rope out, gapes, then bites again.
    gHead: { pivot: NECK, keys: [[50, {}], [95, { r: -26 }, 'out'], [180, { r: -20 }], [250, { r: -14 }], [320, { r: 4 }, 'in'], [360, {}, 'out']] },
    jaw: { pivot: CHIN, keys: [[50, {}], [75, { r: 16 }, 'out'], [180, { r: 12 }], [250, {}]] },
    tail: { pivot: RUMP, keys: [[50, {}], [100, { r: 22 }, 'out'], [160, { r: -8 }], [220, { r: 14 }], [300, {}]] },
    spit: spit(60),
    palA: hop(0),
    palB: hop(20),
    palC: hop(40),
  };
  Object.assign(tracks, risingPlanks(returning(from, to), to, 50, 14, 80, 35));
  // A broken plank drops away as the new one comes.
  if (from === 'uneasy' && to === 'calm') tracks.dangle = drop;
  if (from === 'danger' && to === 'uneasy') tracks.dangle2 = drop;
  return tracks;
}

type StillSlot = 'tint' | 'friends' | 'deck' | 'wreckL' | 'wreckR' | 'rail' | 'goat' | 'hero' | 'hole' | 'effects';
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

/** Moves with the bridge as it lifts and settles. */
export const onBridge = (Art: ComponentType<MoveProps> | undefined) => Art && inTrack('bridge', Art);

function undoBeat(stills: Stills, from: Drawn, to: Drawn): FrameBeat<Frame, Slot> {
  const stage = (s: Drawn) => {
    const { deck, rail, friends, goat, hero, hole, effects } = stills[s];
    return { deck: onBridge(deck), rail: onBridge(rail), friends, goat, hero, hole: onBridge(hole), effects };
  };
  const old = stage(from);
  const glow = onBridge(GLOW[to] && inTrack('glow', GLOW[to]));
  const { tint, wreckL, wreckR } = stills[from];
  return {
    id: 'safar-undo',
    frames: framesOf<Frame>(SAFAR_UNDO_BEAT),
    art: {
      from: old,
      mend: {
        // From the last life there is no deck: the planks come back onto the bare rope.
        deck: from === 'lastLife' ? onBridge(P.SafarRepairRopeScene) : old.deck,
        rail: onBridge(stills[to].rail),
        planks: onBridge(P.SafarRepairPlanksScene),
        friends: P.SafarRepairFriendsScene,
        goat: P.SafarRepairGoatScene,
        hero: P.SafarRepairHeroScene,
        hole: old.hole,
      },
      to: stage(to),
    },
    // On through the beat, shown and hidden by their tracks alone.
    cast: { tint: tint && inTrack('tint', tint), wreckL, wreckR, glow, spit: P.SafarRepairSpitScene, sparks: P.SafarRepairSparksScene },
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
      {slot('spit')}
      {slot('hero')}
      {slot('hole')}
      {slot('sparks')}
      {slot('effects')}
    </>
  );
}
