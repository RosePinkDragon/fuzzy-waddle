/**
 * Khana's Undo (#250): the cooker calms a stage over `khanaUndoMs` on the frame player, or, where the stage stays,
 * only the whistle hisses over the running stage. The numbers are those of design/source/KhanaUndoWin.tracks.js,
 * which a test holds them to; the win (`./KhanaWin`) shares the helpers. It doesn't play under reduce motion,
 * keys stay live, and nothing changes size.
 */
import { createContext, useContext, useState, type ComponentType, type ReactNode } from 'react';

import { MOTION } from '@/themes/motion';

import { framesOf, useFrames, type FrameBeat } from '../hero/frames';
import type { Drawn } from '../hero/stages';
import { inTrack, type Key, type KeyTrack } from '../hero/tracks';
import { Still, type MoveProps } from '../move';
import * as P from '../ported';

/** How each still tilts the cooker, and where its hips are. */
const TILT: Record<Drawn, number> = { calm: 0, uneasy: -1.5, danger: -3, lastLife: -4 };
export const HIPS: Record<Drawn, number> = { calm: 166, uneasy: 160, danger: 147, lastLife: 124 };
/** The parts of a stage that calm down with the cooker. */
export const FUSS = ['splats', 'steam', 'dal', 'effects'] as const;
const BASE = [246, 137] as const;
/** When the Undo changes his picture. */
const CUT = 260;

const fade = (keys: readonly (readonly [at: number, o: number, ease?: Key[2]])[]): KeyTrack => ({
  keys: keys.map(([at, o, ease]): Key => [at, { o }, ease]),
});
export const goes = (from: number, to: number) => fade([[0, 1], [from, 1], [to, 0]]);
const comes = (from: number, to: number) => fade([[0, 0], [from, 0], [to, 1]]);
export const isOn = (at: number) => fade([[0, 0], [at, 1, 'step']]);
export const isOff = (at: number) => fade([[0, 1], [at, 0, 'step']]);
export const onFor = (at: number, end: number) => fade([[0, 0], [at, 1, 'step'], [end, 0, 'step']]);

/** The old cooker settles level as it cools away. The calmer one is already there, under it. */
export const settles = (from: Drawn, to: Drawn, start: number, end: number): KeyTrack => ({
  pivot: BASE,
  keys: [[0, {}], [start, {}], [end, { r: TILT[to] - TILT[from], o: 0 }, 'inOut']],
});

/** Two puffs out of the whistle: up, and gone. */
export const hiss = (at: number, up: number): KeyTrack => ({
  keys: [[0, { o: 0 }], [at, { y: 12, o: 0 }, 'step'], [at + up * 0.3, { y: 6 }, 'out'], [at + up, { y: -10, o: 0 }, 'out']],
});

/** Back off his arm and onto its hook, where it swings once. */
export const thaliHome = (from: Drawn, start: number, end: number): KeyTrack => ({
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

/** An Undo, from one stage to the same one or the one below. */
export function undoTracks(from: Drawn, to: Drawn): Record<string, KeyTrack> {
  // The same stage: only the whistle lets go.
  const relief = { hissA: hiss(40, 400), hissB: hiss(170, 430) };
  if (from === to) return relief;
  const half = (HIPS[to] - HIPS[from]) / 2;
  const tracks: Record<string, KeyTrack> = {
    ...relief,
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
  if (from === 'lastLife') {
    tracks.tint = goes(60, 500);
    // Up off the floor and into his hand.
    tracks.floorLadle = {
      pivot: [66, 182],
      keys: [
        [0, {}],
        [40, {}],
        [170, { x: 32, y: -98, r: 22 }, 'out'],
        [CUT, { x: 66 - half, y: -92, r: 46 }, 'in'],
        [CUT, { x: 66 - half, y: -92, r: 46, o: 0 }, 'step'],
      ],
    };
  }
  if (from === 'danger') tracks.thali = thaliHome('danger', CUT, 430);
  return tracks;
}

type StillSlot = 'tint' | 'splats' | 'cat' | 'thali' | 'flames' | 'steam' | 'dal' | 'cooker' | 'effects' | 'floorLadle' | 'hero';
export type KhanaStills = Record<Drawn, Partial<Record<StillSlot, ComponentType<MoveProps>>>>;

/** One frame, with every picture on through it: the tracks do the rest. */
export function beatOf(
  id: string,
  cast: Partial<Record<string, ComponentType<MoveProps>>>,
  tracks: Record<string, KeyTrack>,
  ms: number,
): FrameBeat<'beat', string> {
  const art = { beat: {} };
  return { id, frames: framesOf<'beat'>([{ frame: 'beat', share: 1 }]), art, cast, tracks, ms, holdMs: 0, Move: Still };
}

const HissContext = createContext(0);
/** Gives the running stages the number of an Undo that keeps the stage, or 0, without drawing their art again. */
export const HissProvider = HissContext.Provider;

function HissBeat() {
  const [beat] = useState(() => beatOf('khana-hiss', { hiss: P.KhanaHobHissScene }, undoTracks('calm', 'calm'), MOTION.khanaUndoMs));
  return useFrames(beat, true, false)('hiss');
}

/** The hiss of an Undo that keeps the stage, in its place among the stage's parts. */
export function Hiss() {
  const n = useContext(HissContext);
  return n ? <HissBeat key={n} /> : null;
}

/** The parts drawn twice: the old stage's fades out over the new one's. */
const TWINS = ['splats', 'cat', 'flames', 'steam', 'dal', 'cooker', 'effects', 'hero'] as const;

function undoBeat(stills: KhanaStills, from: Drawn, to: Drawn) {
  const cast: Partial<Record<string, ComponentType<MoveProps>>> = { hiss: P.KhanaHobHissScene };
  const tracked = (name: string, Art: ComponentType<MoveProps> | undefined) => {
    if (Art) cast[name] = inTrack(name, Art);
  };
  for (const part of TWINS) {
    tracked(`${part}Before`, stills[from][part]);
    tracked(`${part}After`, stills[to][part]);
  }
  // These have no track of their own name: their art's part takes it.
  if (from === 'lastLife') Object.assign(cast, { tint: inTrack('tint', stills[from].tint!), floorLadle: stills[from].floorLadle });
  // Off danger it is his shield, and flies home.
  if (from === 'danger') cast.thali = stills.calm.thali;
  return beatOf('khana-undo', cast, undoTracks(from, to), MOTION.khanaUndoMs);
}

interface KhanaUndoProps {
  stills: KhanaStills;
  from: Drawn;
  to: Drawn;
  /** The stages' kitchen, which hangs between the sky's tint and the splats. */
  kitchen: ReactNode;
}

/** The stages' place while an Undo steps the stage back. Plays once as it mounts. */
export function KhanaUndo({ stills, from, to, kitchen }: KhanaUndoProps) {
  const [beat] = useState(() => undoBeat(stills, from, to));
  const slot = useFrames(beat, true, false);
  const Thali = from === 'danger' ? undefined : stills[to].thali;
  /** The new stage's part, under the old one's. */
  const twin = (part: (typeof TWINS)[number]) => (
    <>
      {slot(`${part}After`)}
      {slot(`${part}Before`)}
    </>
  );
  return (
    <>
      {slot('tint')}
      {kitchen}
      {twin('splats')}
      {twin('cat')}
      {/* Still on its hook, it is drawn plain. */}
      {Thali ? <Thali /> : slot('thali')}
      {twin('flames')}
      {twin('steam')}
      {twin('dal')}
      {twin('cooker')}
      {slot('hiss')}
      {twin('effects')}
      {slot('floorLadle')}
      {twin('hero')}
    </>
  );
}
