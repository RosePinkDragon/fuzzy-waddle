/**
 * Tyohar's blast (#225): design/source/TyoharFailBeat on the frame player, moved by the `fail` tracks of
 * TyoharStageMotion (a test holds them to that file). The bomb bangs, he flies out of the top and falls straight
 * back into the hole, every light goes out and his ghost rises with its sparkler. It ends as
 * `flopDelayMs('tyohar')` does, and the flop screen is the last frame 20 units lower (design/source/TyoharFlop),
 * so a run that was already lost shows that frame still. Nothing changes size.
 */
import { createContext, useContext, type ComponentType } from 'react';
import { G } from 'react-native-svg';

import type { LifeMark } from '@/game/difficulty';
import { MOTION, TYOHAR_BLAST_TIMES } from '@/themes/motion';

import { DiyaRow } from '../DiyaRow';
import { framesOf, useFrames, type FrameBeat } from '../hero/frames';
import { inTrack, warpAt, warpLayers, type ChannelTrack, type Stop, type Track } from '../hero/tracks';
import { Still, type MoveProps } from '../move';
import * as P from '../ported';

type Tracks = Readonly<Record<string, Track>>;

export interface Layer {
  Art: ComponentType<MoveProps>;
  /** Keyed by the art's `data-move` names, on the beat's clock. */
  tracks: Tracks;
}

/** Off until `at`, then on. */
const from = (at: number): Stop[] => [[0, 0], [at, 1, 'step']];
/** On until `at`, then off. */
const until = (at: number): Stop[] => [[0, 1], [at, 0, 'step']];
const during = (a: number, b: number): Stop[] => [...from(a), [b, 0, 'step']];
const fade = (o: Stop[]): ChannelTrack => ({ channels: { o } });

/** Full for a moment, then gone by `end`. */
const goes = (start: number, end: number): Stop[] => [[0, 1], [start, 1], [end, 0]];

/** The bomb and him on it shake before the bang. */
const shake: ChannelTrack = { pivot: [232, 179], channels: { o: until(130), r: [[0, 0], [40, 3], [80, -3], [120, 2]] } };

/** A piece of the bomb: it flies out and up, slowing, and fades. */
function chunk(x: [number, number, number], y: [number, number, number], gone: number): ChannelTrack {
  return {
    channels: {
      o: [[0, 0], [130, 1, 'step'], [480, 1], [gone, 0]],
      x: [[130, x[0], 'step'], [520, x[1], 'out'], [960, x[2]]],
      y: [[130, y[0], 'step'], [520, y[1], 'out'], [960, y[2]]],
    },
  };
}

/** A half of the shell: it spins away, lands and bounces once. */
function shell(x: Stop, y: readonly Stop[], r: Stop): ChannelTrack['channels'] {
  return { x: [[130, 0, 'step'], x], y: [[130, 0, 'step'], ...y], r: [[130, 0, 'step'], r] };
}
const SHELLS = {
  shellL: { pivot: [220, 154], channels: shell([560, -62], [[320, -46, 'out'], [560, 20, 'in'], [610, 16, 'out'], [660, 20, 'in']], [560, -262]) },
  shellR: { pivot: [244, 154], channels: shell([600, 66], [[340, -54, 'out'], [600, 22, 'in'], [650, 17, 'out'], [700, 22, 'in']], [600, 248]) },
} as const;
/** From here both halves lie still, and the art drawn at rest takes over, so nothing settles moved on show. */
const REST = 700;
export const SHELLS_REST_MS = warpAt(TYOHAR_BLAST_TIMES, REST);

const flying = ({ pivot, channels }: (typeof SHELLS)['shellL' | 'shellR']): ChannelTrack => ({
  pivot,
  channels: { ...channels, o: during(130, REST) },
});

/** Which diyas the row shows, for the two layers of the beat. */
const Marks = createContext<LifeMark[]>([]);

/** Every open diya as the lost run leaves it. */
function OutDiyas() {
  return <DiyaRow marks={useContext(Marks)} still part="open" />;
}

/** The row as it was just before: the last life's diya still lit. */
function LitDiyas() {
  const marks = useContext(Marks);
  const last = marks.lastIndexOf('used');
  return <DiyaRow marks={marks.map((mark, i) => (i === last ? 'live' : mark))} still part="open" />;
}

/**
 * What changes in the blast, in drawing order. The lamps and bulbs are drawn without their loops here: a part
 * with a paint of its own ignores the fade around it, so the lights would not go out.
 */
const DRAWN_LAYERS = {
  lamps: {
    Art: P.TyoharFailStartLampsScene,
    tracks: { lamps: fade([[0, 1], [180, 1], [240, 0.3], [300, 0.8], [420, 0]]) },
  },
  street: { Art: P.TyoharFailStartStreetScene, tracks: { doorLight: fade(goes(260, 420)) } },
  string: { Art: P.TyoharFailStartStringScene, tracks: { bulbs: fade(goes(220, 400)), lantern: fade(goes(240, 420)) } },
  diyasLit: { Art: inTrack('diyasLit', LitDiyas), tracks: { diyasLit: fade(until(150)) } },
  diyasOut: { Art: inTrack('diyasOut', OutDiyas), tracks: { diyasOut: fade(from(150)) } },
  tint: { Art: P.TyoharFailStartTintScene, tracks: { tint: fade(goes(130, 380)) } },
  night: { Art: P.TyoharFailDarkNightScene, tracks: { night: fade([[0, 0], [260, 0], [460, 1]]) } },
  fuse: { Art: P.TyoharFailStartFuseScene, tracks: { fuse: fade(until(130)) } },
  monkeyHop: {
    Art: P.TyoharFailStartMonkeyScene,
    tracks: { monkeyHop: { channels: { o: until(860), y: [[0, 0, 'step'], [130, 0], [190, -5, 'out'], [270, 0, 'in']] } } },
  },
  monkeyPeek: { Art: P.TyoharFailThudMonkeyScene, tracks: { monkeyPeek: fade(from(860)) } },
  hole: { Art: P.TyoharFailBangHoleScene, tracks: { hole: fade(from(130)) } },
  bomb: { Art: P.TyoharFailStartBombScene, tracks: { bomb: shake } },
  heroTied: { Art: P.TyoharFailStartHeroScene, tracks: { heroTied: shake } },
  spark: {
    Art: P.TyoharFailStartSparkScene,
    tracks: { spark: { channels: { o: until(130), x: [[0, 0], [110, 8]], y: [[0, 0], [50, -1], [110, 8]] } } },
  },
  effects: {
    Art: P.TyoharFailBangEffectsScene,
    tracks: {
      chunk1: chunk([-18.5, -74, -81.4], [-1, -4, -14], 760),
      chunk2: chunk([18.5, 74, 81.4], [-2, -8, -18], 785),
      chunk3: chunk([-13, -52, -57.2], [-11, -44, -54], 810),
      chunk4: chunk([13.5, 54, 59.4], [-11.5, -46, -56], 835),
      chunk5: chunk([-22, -88, -96.8], [6.5, 26, 16], 860),
      chunk6: chunk([22, 88, 96.8], [6, 24, 14], 885),
      chunk7: chunk([-5, -20, -22], [-5.5, -22, -32], 910),
      chunk8: chunk([5.5, 22, 24.2], [-6.5, -26, -36], 935),
      bang: fade([[0, 0], [130, 1, 'step'], [270, 1], [430, 0]]),
    },
  },
  shellsFly: { Art: P.TyoharFailBangShellScene, tracks: { shellL: flying(SHELLS.shellL), shellR: flying(SHELLS.shellR) } },
  shellsRest: { Art: P.TyoharFailOutShellScene, tracks: { shellL: fade(from(REST)), shellR: fade(from(REST)) } },
  heroUp: {
    Art: P.TyoharFailBangHeroScene,
    tracks: {
      heroUp: { pivot: [232, 125], channels: { o: during(130, 455), y: [[130, -8, 'step'], [170, -12], [480, -205, 'in']], r: [[130, 0, 'step'], [480, 14]] } },
    },
  },
  heroFall: {
    Art: P.TyoharFailDropHeroScene,
    tracks: {
      heroFall: { pivot: [232, 125], channels: { o: during(480, 872), y: [[480, -178, 'step'], [600, -103], [870, 112]], r: [[480, -5, 'step'], [870, 3]] } },
    },
  },
  ghost: {
    Art: P.TyoharFailOutGhostScene,
    tracks: {
      ghost: { channels: { o: from(890), x: [[890, 3, 'step'], [1040, -3, 'inOut'], [1180, 0, 'inOut']], y: [[890, 86, 'step'], [1170, 0, 'out']] } },
    },
  },
  holeFront: {
    Art: P.TyoharFailDarkHoleFrontScene,
    tracks: { holeRim: fade(from(130)), holeShade: fade([[0, 0], [260, 0], [460, 1]]) },
  },
  dust: {
    Art: P.TyoharFailThudDustScene,
    tracks: { thud: { channels: { o: [[0, 0], [850, 1, 'step'], [960, 1], [1090, 0]], y: [[850, 4, 'step'], [1000, -7, 'out']] } } },
  },
} satisfies Record<string, Layer>;

type Slot = keyof typeof DRAWN_LAYERS;

/** The times above are the mockups' 1200ms. These are as played (#236). */
export const BLAST_LAYERS = warpLayers<Slot, Layer>(DRAWN_LAYERS, TYOHAR_BLAST_TIMES);

const layers = Object.entries(BLAST_LAYERS) as [Slot, Layer][];
const bySlot = <T,>(of: (layer: Layer) => T) => Object.fromEntries(layers.map(([slot, layer]) => [slot, of(layer)])) as Record<Slot, T>;

/** One frame, with every layer on through it: the tracks do the rest. */
const BLAST: FrameBeat<'beat', Slot> = {
  id: 'tyohar-fail',
  frames: framesOf<'beat'>([{ frame: 'beat', share: 1 }]),
  art: { beat: {} },
  cast: bySlot((layer) => layer.Art),
  castTracks: bySlot((layer) => layer.tracks),
  ms: MOTION.tyoharFailBeatMs,
  holdMs: MOTION.failHoldReducedMs,
  Move: Still,
};

interface TyoharFailProps {
  /** As the lost run leaves them: none live. */
  marks: LifeMark[];
  animate: boolean;
  reduced: boolean;
}

export function TyoharFail({ marks, animate, reduced }: TyoharFailProps) {
  const slot = useFrames(BLAST, animate, reduced);
  return (
    <Marks.Provider value={marks}>
      {layers.map(([name]) => (
        <G key={name}>
          {/* A locked bowl has a paint of its own, which no fade covers: it is drawn once, on all through. */}
          {name === 'diyasLit' && <DiyaRow marks={marks} still part="locked" />}
          {slot(name)}
        </G>
      ))}
    </Marks.Provider>
  );
}

/** A run's seven diyas, all out: what the picture shows if it isn't told. */
const RUN_OUT: LifeMark[] = Array<LifeMark>(7).fill('used');

/** The flop screen's picture, 366x220: the last frame, still, with more sky above it. */
export function TyoharFlop({ marks = RUN_OUT }: { marks?: LifeMark[] }) {
  return (
    <G transform="translate(0 20)">
      <P.TyoharFlopHeadroomScene />
      <P.TyoharCalmBackdropScene />
      <P.TyoharCalmSkyScene />
      <TyoharFail marks={marks} animate={false} reduced={false} />
    </G>
  );
}
