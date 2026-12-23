/**
 * Tyohar's win (#227): design/source/TyoharUndoWin over `tyoharWinBeatMs`, inside the solved pause, on the frame
 * player, moved by the `win` and `winFromLastLife` tracks of TyoharStageMotion (a test holds them to that
 * file). The spark fizzles, the twine snaps, he leaps free and the bomb opens into petals. From the last life
 * his puff works first, and the same leap comes a moment later. The diyas stay live, and the fireworks are on
 * the sky's layer. A word that was already solved shows the end, still, and reduce motion fades to it. Only
 * the pictures the beat needs now are mounted. Nothing changes size.
 */
import { useContext, useEffect, useState, type ComponentType } from 'react';
import { G } from 'react-native-svg';

import { MOTION, TYOHAR_WIN_TIMES } from '@/themes/motion';

import { framesOf, useFrames, type FrameBeat } from '../hero/frames';
import type { Drawn } from '../hero/stages';
import { inTrack, warpTracks, type ChannelTrack, type Stop } from '../hero/tracks';
import { Still, type MoveProps } from '../move';
import * as P from '../ported';
import { Fuse, FuseContext, KNOTS, RestingSpark, SPARK_HOME, UNLIT } from './Fuse';
import type { UndoStills } from './TyoharUndo';

/** Off until `at`, then on. */
const on = (at: number): Stop[] => [[0, 0], [at, 1, 'step']];
/** On until `at`, then off. */
const off = (at: number): Stop[] => [[0, 1], [at, 0, 'step']];
/** Full until `start`, then gone by `end`. */
const goes = (start: number, end: number): Stop[] => [[0, 1], [start, 1], [end, 0]];
const fade = (o: Stop[]): ChannelTrack => ({ channels: { o } });
const round = (n: number) => Math.round(n * 10) / 10;

/** Two hops from `at`, `up` ms each way, with a `rest` on the ground between. */
const hops = (at: number, height: number, up: number, rest: number, again = up): Stop[] => {
  const second = at + 2 * up + rest;
  return [
    [at, 0],
    [at + up, height, 'out'],
    [at + 2 * up, 0, 'in'],
    [second, 0],
    [second + again, height, 'out'],
    [second + again + up, 0, 'in'],
  ];
};

/** The bomb shakes, then it is open. */
const shake = (at: number): ChannelTrack => ({
  pivot: [232, 179],
  channels: { o: off(at + 140), r: [[0, 0], [at, 0], [at + 50, 4], [at + 100, -4], [at + 140, 0]] },
});

/** A petal thrown `x` across and up to `y`, which then drifts on and settles lower. */
const petal = (at: number, x: number, y: number): ChannelTrack => ({
  channels: {
    o: on(at),
    x: [[at, 0, 'step'], [at + 310, x, 'out'], [1100, round(x * 1.15)]],
    y: [[at, 0, 'step'], [at + 310, y, 'out'], [1100, y + 18, 'in']],
  },
});

/** A half of the shell falls open. */
const shell = (at: number, way: 1 | -1): ChannelTrack => ({
  pivot: [232, 179],
  channels: { o: on(at), r: [[at, 0, 'step'], [at + 200, 66 * way, 'out'], [at + 280, 60 * way, 'inOut']] },
});

/** A length of twine flies off to one side, turning as it goes. */
const rope = (at: number, way: 1 | -1, x: number): ChannelTrack => ({
  pivot: [x, 116],
  channels: {
    o: [[0, 0], [at, 1, 'step'], [at + 150, 1], [at + 280, 0]],
    x: [[at, 0, 'step'], [at + 280, 46 * way, 'out']],
    y: [[at, 0, 'step'], [at + 110, -14, 'out'], [at + 280, 16, 'in']],
    r: [[at, 0, 'step'], [at + 280, 150 * way]],
  },
});

/** Keyed by the art's `data-move` names, as played: twice the times of `drawnTracks` (#236). */
export const winTracks = (from: Drawn) => warpTracks(drawnTracks(from), TYOHAR_WIN_TIMES);

/** On the mockups' 1100ms clock. */
function drawnTracks(from: Drawn): Record<string, ChannelTrack> {
  const last = from === 'lastLife';
  /** From the last life he has to puff the spark out first. */
  const late = last ? 60 : 0;
  const snap = 160 + late;
  return {
    ...(last && { tint: fade(goes(60, 280)) }),
    fuse: fade(goes(300 + late, 460 + late)),
    monkeyBefore: fade(off(300)),
    monkeyJump: { channels: { o: on(300), y: hops(300, -12, 100, 140) } },
    bomb: shake(300 + late),
    anaar: {
      channels: {
        o: [[0, 0], [480 + late, 0], [620 + late, 1]],
        y: [[480 + late, 14, 'step'], [640 + late, 0, 'out']],
      },
    },
    petals1: petal(450 + late, -34, -58),
    petals2: petal(450 + late, -10, -72),
    petals3: petal(450 + late, 16, -64),
    petals4: petal(450 + late, 40, -48),
    shellL: shell(440 + late, -1),
    shellR: shell(440 + late, 1),
    spark: fade(goes(30, 170)),
    puff: {
      channels: { o: [[0, 0], [60, 0], [160, 1], [300, 1], [520, 0]], y: [[60, 4, 'step'], [520, -12, 'out']] },
    },
    heroTied: fade(off(snap)),
    ropeDrop: { channels: { o: [[0, 0], [snap, 1, 'step'], [snap + 220, 1], [snap + 300, 0]], y: [[snap, -48, 'step'], [snap + 140, 0, 'in']] } },
    ropeL: rope(snap, -1, 221),
    ropeR: rope(snap, 1, 243),
    heroLeap: {
      pivot: [292, 120],
      channels: {
        o: [[0, 0], [snap, 1, 'step'], [snap + 360, 0, 'step']],
        x: [[snap, -58, 'step'], [snap + 360, 7]],
        y: [[snap, -6, 'step'], [snap + 170, -26, 'out'], [snap + 360, 16, 'in']],
        r: [[snap, -10, 'step'], [snap + 360, 4]],
      },
    },
    heroLand: { pivot: [290, 178], channels: { o: on(520 + late), y: hops(520 + late, -13, 110, 60, 100) } },
  };
}

/** His puff, at the spark's place. The art has it at the place of four lives. */
function Puff({ Move = Still }: MoveProps) {
  const [x, y] = KNOTS[UNLIT - useContext(FuseContext).lit];
  return (
    <G transform={`translate(${x - SPARK_HOME[0]} ${y - SPARK_HOME[1]})`}>
      <P.TyoharSnapEffectsScene Move={Move} />
    </G>
  );
}

/** In drawing order, as the storyboard frames have them. */
const SLOTS = [
  'tint',
  'fuse',
  'monkeyBefore',
  'monkeyJump',
  // Under the bomb: it comes on a moment before the bomb is gone, and must not cover it.
  'shadow',
  'bomb',
  'anaar',
  'petals',
  'shell',
  'spark',
  'puff',
  'ropes',
  'heroTied',
  'heroLeap',
  'heroLand',
] as const;
type Slot = (typeof SLOTS)[number];

interface Picture {
  Art: ComponentType<MoveProps>;
  /** The tracks that show and hide it. None: it is on to the end. */
  names?: readonly string[];
  /** It comes on only as this one is gone. */
  after?: string;
}

/** When a track first shows its part, and when the part is gone for good. */
export function windowOf({ channels }: ChannelTrack): [from: number, to: number] {
  const stops = channels.o!;
  const first = stops.findIndex(([, o]) => o > 0);
  const from = first === 0 ? 0 : stops[stops[first][2] === 'step' ? first : first - 1][0];
  const end = stops[stops.length - 1];
  return [from, end[1] === 0 ? end[0] : Infinity];
}

function winBeat(stills: UndoStills, from: Drawn) {
  const { tint, monkey, bomb, hero } = stills[from];
  const tracks = winTracks(from);
  const tracked = (name: string, Art: ComponentType<MoveProps>): Picture => ({ Art: inTrack(name, Art), names: [name] });
  const own = (Art: ComponentType<MoveProps>, ...names: string[]): Picture => ({ Art, names });
  const pictures: Partial<Record<Slot, Picture>> = {
    tint: from === 'lastLife' ? tracked('tint', tint!) : undefined,
    fuse: tracked('fuse', Fuse),
    monkeyBefore: tracked('monkeyBefore', monkey!),
    monkeyJump: own(P.TyoharPartyMonkeyScene, 'monkeyJump'),
    bomb: own(bomb!, 'bomb'),
    // The open bomb leaves only its shadow.
    shadow: { Art: P.TyoharPartyBombScene, after: 'bomb' },
    anaar: own(P.TyoharPartyAnaarScene, 'anaar'),
    petals: own(P.TyoharPartyPetalsScene, 'petals1', 'petals2', 'petals3', 'petals4'),
    shell: own(P.TyoharPartyShellScene, 'shellL', 'shellR'),
    // In calm the fuse isn't lit: there is no spark to fizzle, and nothing to puff at.
    spark: from === 'calm' ? undefined : own(RestingSpark, 'spark'),
    puff: from === 'calm' ? undefined : own(Puff, 'puff'),
    ropes: own(P.TyoharLeapRopesScene, 'ropeDrop', 'ropeL', 'ropeR'),
    heroTied: tracked('heroTied', hero!),
    heroLeap: own(P.TyoharLeapHeroScene, 'heroLeap'),
    heroLand: own(P.TyoharPartyHeroScene, 'heroLand'),
  };
  const cast = SLOTS.flatMap((slot) => {
    const picture = pictures[slot];
    if (!picture) return [];
    const windows = (picture.names ?? []).map((name) => windowOf(tracks[name]));
    const gone = picture.after ? windowOf(tracks[picture.after])[1] : 0;
    const start = windows.length ? Math.min(...windows.map(([a]) => a)) : gone;
    const end = windows.length ? Math.max(...windows.map(([, b]) => b)) : Infinity;
    return [{ slot, Art: picture.Art, from: Math.max(0, start - MOTION.winMountLeadMs), to: end + MOTION.winUnmountLagMs }];
  });
  /** When what is mounted changes, and the end of the beat. */
  const end = MOTION.tyoharWinBeatMs + MOTION.winUnmountLagMs;
  const cuts = [...new Set([...cast.flatMap((p) => [p.from, p.to]), end])].filter((ms) => ms > 0 && ms <= end);
  return { tracks, cast, cuts };
}

/** One frame with every picture on through it: the tracks do the rest. */
const FRAMES = framesOf<'beat'>([{ frame: 'beat', share: 1 }]);

interface TyoharWinProps {
  stills: UndoStills;
  from: Drawn;
  animate: boolean;
  reduced: boolean;
}

/** Plays once as it mounts. */
export function TyoharWin({ stills, from, animate, reduced }: TyoharWinProps) {
  const [{ tracks, cast, cuts }] = useState(() => winBeat(stills, from));
  const [ms, setMs] = useState(0);
  const length = (reduced ? MOTION.reducedFadeMs : MOTION.tyoharWinBeatMs) + MOTION.winUnmountLagMs;
  /** After it the end is drawn plain, so no settled move is left to be dropped. */
  const playing = animate && ms < length;

  useEffect(() => {
    if (!animate) return;
    const timers = (reduced ? [length] : cuts).map((at) => setTimeout(() => setMs(at), at));
    return () => timers.forEach(clearTimeout);
  }, [animate, reduced, length, cuts]);

  // Still: what the beat ends on. Reduced: what it starts and ends on, to fade between.
  const mounted = cast.filter((p) => {
    if (!playing) return p.to === Infinity;
    if (reduced) return p.from === 0 || p.to === Infinity;
    return p.from <= ms && ms < p.to;
  });
  const beat: FrameBeat<'beat', Slot> = {
    id: 'tyohar-win',
    frames: FRAMES,
    art: { beat: {} },
    cast: Object.fromEntries(mounted.map((p) => [p.slot, p.Art])),
    tracks,
    ms: MOTION.tyoharWinBeatMs,
    // Under reduce motion nothing holds: the stage fades straight to the last frame.
    holdMs: 0,
    Move: Still,
  };
  const slot = useFrames(beat, playing, reduced);
  return SLOTS.map((name) => (
    <G key={name} testID={beat.cast![name] && `tyohar-win-${name}`}>
      {slot(name)}
    </G>
  ));
}
