/**
 * Tyohar's Undo (#226): design/source/TyoharUndoWin over `reliefMs` on the frame player, moved by the `undo`
 * tracks of TyoharStageMotion (a test holds them to that file). The relit diya flares, and where the stage steps
 * back the old picture fades into the new one. The diyas, fuse and spark stay live: `TyoharGame` switches them.
 * It doesn't play under reduce motion, and nothing changes size.
 */
import { useState, type ComponentType } from 'react';
import { Circle, G, Path } from 'react-native-svg';

import { MOTION } from '@/themes/motion';

import { diyaX } from '../DiyaRow';
import { framesOf, useFrames, type FrameBeat } from '../hero/frames';
import type { Drawn } from '../hero/stages';
import { inTrack, type ChannelTrack, type Stop, type Track } from '../hero/tracks';
import { Still, type MoveProps } from '../move';
import { Fuse, Spark } from './Fuse';

const fade = (o: Stop[]): ChannelTrack => ({ channels: { o } });
const out = fade([[0, 1], [100, 1], [240, 0]]);

export const UNDO_TRACKS = {
  flare: fade([[0, 0], [60, 1, 'step'], [200, 1], [360, 0]]),
  tint: fade([[0, 1], [300, 0]]),
  monkeyBefore: out,
  monkeyAfter: fade([[0, 0], [100, 0], [240, 1]]),
  heroBefore: { channels: { o: [[0, 1], [120, 1], [240, 0]], x: [[80, 0, 'step'], [240, 8, 'in']] } },
  heroAfter: { channels: { o: [[0, 0], [120, 0], [240, 1]], x: [[120, -10, 'step'], [340, 0, 'out']] } },
} satisfies Record<string, Track>;

/** One frame, with every layer on through it: the tracks do the rest. */
function beatOf<Slot extends string>(
  id: string,
  cast: Partial<Record<Slot, ComponentType<MoveProps>>>,
  tracks: Readonly<Record<string, Track>>,
): FrameBeat<'beat', Slot> {
  const art = { beat: {} };
  return { id, frames: framesOf<'beat'>([{ frame: 'beat', share: 1 }]), art, cast, tracks, ms: MOTION.reliefMs, holdMs: 0, Move: Still };
}

/** A burst of light behind the flame at `x`. */
function burst(x: number) {
  const at = (dx: number, dy: number) => `${x + dx} ${125 + dy}`;
  const rays = [
    [12, 0, 18, 0],
    [8.5, 8.5, 12.7, 12.7],
    [0, 12, 0, 18],
    [-8.5, 8.5, -12.7, 12.7],
    [-12, 0, -18, 0],
    [-8.5, -8.5, -12.7, -12.7],
    [0, -12, 0, -18],
    [8.5, -8.5, 12.7, -12.7],
  ];
  return (
    <>
      <Circle cx={x} cy="125" r="16" fill="#FFD23F" opacity="0.6" />
      <Path
        d={rays.map(([a, b, c, d]) => `M${at(a, b)}L${at(c, d)}`).join('')}
        fill="none"
        stroke="#FFF1B8"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  );
}

/** The flare on each diya an Undo relights, of `count`. Plays once as it mounts. */
export function Flare({ spots, count }: { spots: readonly number[]; count: number }) {
  const [beat] = useState(() => {
    const Burst = () => spots.map((spot) => <G key={spot}>{burst(diyaX(spot, count))}</G>);
    return beatOf('tyohar-flare', { flare: inTrack('flare', Burst) }, UNDO_TRACKS);
  });
  return useFrames(beat, true, false)('flare');
}

type StillSlot = 'tint' | 'monkey' | 'bomb' | 'hero' | 'effects';
export type UndoStills = Record<Drawn, Partial<Record<StillSlot, ComponentType<MoveProps>>>>;
type Slot = 'tint' | 'monkeyBefore' | 'monkeyAfter' | 'bomb' | 'heroBefore' | 'heroAfter' | 'effects' | 'spark';

function stagesBeat(stills: UndoStills, from: Drawn, to: Drawn) {
  const moved = (name: string, Art: ComponentType<MoveProps> | undefined) => Art && inTrack(name, Art);
  return beatOf<Slot>(
    'tyohar-undo',
    {
      tint: moved('tint', stills[from].tint),
      monkeyBefore: moved('monkeyBefore', stills[from].monkey),
      monkeyAfter: moved('monkeyAfter', stills[to].monkey),
      bomb: stills[to].bomb,
      heroBefore: moved('heroBefore', stills[from].hero),
      heroAfter: moved('heroAfter', stills[to].hero),
      // Only the new stage's lines, which come in with him.
      effects: moved('heroAfter', stills[to].effects),
      // Back to calm the fuse is out again: the spark goes as the monkey does.
      // Its own track name: the art has a part called `spark`, which must stay while the spark runs back.
      spark: to === 'calm' ? inTrack('sparkOut', Spark) : Spark,
    },
    { ...UNDO_TRACKS, sparkOut: out },
  );
}

/** The stages' place while an Undo steps the stage back. Plays once as it mounts. */
export function TyoharUndo({ stills, from, to }: { stills: UndoStills; from: Drawn; to: Drawn }) {
  const [beat] = useState(() => stagesBeat(stills, from, to));
  const slot = useFrames(beat, true, false);
  return (
    <>
      {slot('tint')}
      <Fuse />
      {slot('monkeyBefore')}
      {slot('monkeyAfter')}
      {slot('bomb')}
      {slot('heroBefore')}
      {slot('heroAfter')}
      {slot('effects')}
      {slot('spark')}
    </>
  );
}
