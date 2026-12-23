/**
 * Khana's cooker blast (#249): design/source/KhanaFailBeat on the frame player, moved by the tracks at the end of
 * that file (a test holds them to it). The cooker shakes and bursts, the dal hits the ceiling, the lid lands on the
 * jars, a drop lands on the cat and the cook's ghost rises. It ends as `flopDelayMs('khana')` does, and the flop
 * screen is the last frame 20 units lower (design/source/KhanaFlop), so a run that was already lost shows that
 * frame still. Nothing changes size.
 */
import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { G } from 'react-native-svg';

import { MOTION } from '@/themes/motion';

import { framesOf, useFrames, type FrameBeat } from '../hero/frames';
import { inTrack, type ChannelTrack, type Stop, type Track } from '../hero/tracks';
import { Still, type MoveProps } from '../move';
import * as P from '../ported';

export interface Layer {
  Art: ComponentType<MoveProps>;
  /** Keyed by the art's `data-move` names, on the beat's clock. */
  tracks: Readonly<Record<string, Track>>;
}

/** The pot bursts: what was on the last life goes, and what the blast draws comes. */
const BANG = 320;

/** Off until `at`, then on. */
const from = (at: number): Stop[] => [[0, 0], [at, 1, 'step']];
/** On until `at`, then off. */
const until = (at: number): Stop[] => [[0, 1], [at, 0, 'step']];
const during = (a: number, b: number): Stop[] => [...from(a), [b, 0, 'step']];
const fade = (o: Stop[]): ChannelTrack => ({ channels: { o } });

/** A slot of the last life's art, following the one track `name` as a whole. */
const whole = (name: string, Art: ComponentType<MoveProps>, track: ChannelTrack): Layer => ({
  Art: inTrack(name, Art),
  tracks: { [name]: track },
});

/** A splat on the wall, there from `at`. */
const splat = (at: number) => fade(from(at));

/** A piece of the burst. All three keep the same stops, or the fire would seem to close in on itself. */
const burst = fade([[0, 0], [BANG, 1, 'step'], [700, 1], [1100, 0]]);

/** A puff of smoke from the burst pot: it comes up 20 units as it fades in. */
function smoke(start: number, shown: number, rest: number): ChannelTrack {
  return { channels: { o: [[0, 0], [start, 0], [shown, 1]], y: [[start, 20], [rest, 0, 'out']] } };
}

/** A drop of dal off the pot, gone at `end`. `y` is its path up, or up and back down. */
function blob(end: number, x: number, y: readonly Stop[]): ChannelTrack {
  return { channels: { o: during(BANG, end), x: [[BANG, 0], [end, x]], y: [[BANG, 0], ...y] } };
}
const up = (end: number, y: number): Stop[] => [[end, y, 'out']];
const arc = (peakAt: number, peak: number, end: number, y: number): Stop[] => [[peakAt, peak, 'out'], [end, y, 'in']];

/** What changes in the blast, in drawing order. The times are as played. */
export const BLOW_LAYERS = {
  tint: whole('tint', P.KhanaLastLifeTintScene, fade([[0, 1], [BANG, 1], [700, 0]])),
  dim: { Art: P.KhanaFailOutDimScene, tracks: { dim: fade([[0, 0], [500, 0], [1100, 1]]) } },
  splats: {
    Art: P.KhanaFailOutNewSplatsScene,
    tracks: { splat1: splat(560), splat2: splat(520), splat3: splat(600), splat4: splat(640) },
  },
  catBefore: whole('catBefore', P.KhanaLastLifeCatScene, {
    channels: { o: until(1440), y: [[0, 0], [BANG, 0], [440, -7, 'out'], [600, 0, 'in']] },
  }),
  catDal: {
    Art: P.KhanaFailOutCatScene,
    tracks: { catDal: { channels: { o: from(1440), y: [[1440, 0], [1510, 2.5, 'out'], [1640, 0, 'inOut']] } } },
  },
  flames: whole('flames', P.KhanaLastLifeFlamesScene, fade(until(BANG))),
  burst: { Art: P.KhanaFailBangEffectsScene, tracks: { burstOuter: burst, burstMid: burst, burstCore: burst } },
  steamBefore: whole('steamBefore', P.KhanaLastLifeSteamScene, fade([[0, 1], [BANG, 1], [520, 0]])),
  smoke: { Art: P.KhanaFailOutSmokeScene, tracks: { smokeA: smoke(600, 1100, 1700), smokeB: smoke(800, 1300, 1900) } },
  cookerBefore: whole('cookerBefore', P.KhanaLastLifeCookerScene, {
    pivot: [246, 137],
    channels: { o: until(BANG), r: [[0, 0], [70, 2.5, 'inOut'], [150, -2.5, 'inOut'], [230, 2.5, 'inOut'], [BANG, -1, 'inOut']] },
  }),
  dalBefore: whole('dalBefore', P.KhanaLastLifeDalScene, fade(until(BANG))),
  shakeLines: whole('shakeLines', P.KhanaDangerEffectsScene, fade(until(BANG))),
  pot: { Art: P.KhanaFailOutPotScene, tracks: { potBurst: fade(from(BANG)) } },
  blobs: {
    Art: P.KhanaFailBangDropsScene,
    tracks: {
      blob1: blob(640, -150, up(640, -118)),
      blob2: blob(600, -88, up(600, -120)),
      blob3: blob(560, -34, up(560, -122)),
      blob4: blob(540, 12, up(540, -122)),
      blob5: blob(580, 52, up(580, -122)),
      blob6: blob(560, -78, arc(440, -36, 560, -14)),
      blob7: blob(520, 71, arc(420, -22, 520, 2)),
      blob8: blob(600, -104, arc(460, -56, 600, -34)),
      blob9: blob(640, -160, arc(480, -22, 640, 22)),
    },
  },
  ceiling: {
    Art: P.KhanaFailOutCeilingScene,
    tracks: { ceiling: { channels: { y: [[0, -50], [540, -50], [720, -12, 'out'], [1600, 0, 'out']] } } },
  },
  catDrop: {
    Art: P.KhanaFailFallDropsScene,
    tracks: { catDrop: { channels: { o: during(1120, 1440), y: [[1120, -62], [1440, 0, 'in']] } } },
  },
  lid: {
    Art: P.KhanaFailOutLidScene,
    tracks: {
      lid: {
        pivot: [318, 62],
        channels: {
          o: from(BANG),
          x: [[BANG, -39], [640, -30], [940, -10, 'step'], [1360, 0]],
          y: [[BANG, 24], [640, -116, 'out'], [940, -116, 'step'], [1360, 0, 'in'], [1430, -5, 'out'], [1500, 0, 'in']],
          r: [[BANG, -17], [640, -150], [940, -120, 'step'], [1360, 0], [1430, -5, 'out'], [1500, 0, 'in']],
        },
      },
    },
  },
  ghost: {
    Art: P.KhanaFailOutGhostScene,
    tracks: {
      ghost: { channels: { o: [[0, 0], [1400, 0], [1560, 1]], x: [[1400, 34], [1900, 0, 'inOut']], y: [[1400, 44], [1900, 0, 'out']] } },
    },
  },
  heroBefore: whole('heroBefore', P.KhanaLastLifeHeroScene, {
    pivot: [118, 184],
    channels: { o: until(BANG), r: [[0, 0], [80, -1.5, 'inOut'], [160, 1.5, 'inOut'], [240, -1.5, 'inOut'], [BANG, 0, 'inOut']] },
  }),
  heroSinged: {
    Art: P.KhanaFailOutHeroScene,
    tracks: {
      heroSinged: {
        pivot: [144, 184],
        channels: {
          o: from(BANG),
          x: [[BANG, 0], [480, -5, 'out'], [760, -5], [1200, 0, 'inOut']],
          y: [[BANG, 0], [480, -13, 'out'], [660, 0, 'in']],
          r: [[BANG, -4], [480, -10, 'out'], [660, -6, 'in'], [900, 5, 'inOut'], [1200, 0, 'inOut']],
        },
      },
    },
  },
} satisfies Record<string, Layer>;

type Slot = keyof typeof BLOW_LAYERS;

const layers = Object.entries(BLOW_LAYERS) as [Slot, Layer][];
const bySlot = <T,>(of: (layer: Layer) => T) => Object.fromEntries(layers.map(([slot, layer]) => [slot, of(layer)])) as Record<Slot, T>;

/** One frame, with every layer on through it: the tracks do the rest. */
const BLOW: FrameBeat<'beat', Slot> = {
  id: 'khana-fail',
  frames: framesOf<'beat'>([{ frame: 'beat', share: 1 }]),
  art: { beat: {} },
  cast: bySlot((layer) => layer.Art),
  castTracks: bySlot((layer) => layer.tracks),
  ms: MOTION.khanaFailBeatMs,
  holdMs: MOTION.failHoldReducedMs,
  Move: Still,
};

interface KhanaFailProps {
  animate: boolean;
  reduced: boolean;
  /** The stages' kitchen, which hangs between the sky's tint and the dim. */
  kitchen: ReactNode;
  /** How far up the dal on the ceiling is drawn: the flop screen has more sky. */
  ceilingRise?: number;
  /**
   * The stage's own dal, steam and shake lines, coming to rest. They stand in for the blast's, which are drawn
   * at rest, for the first moment, so none snaps to full (#250).
   */
  resting?: Partial<Record<Slot, ReactNode>>;
}

export function KhanaFail({ animate, reduced, kitchen, ceilingRise = 0, resting }: KhanaFailProps) {
  const slot = useFrames(BLOW, animate, reduced);
  const [rested, setRested] = useState(false);
  const settling = animate && !reduced && !!resting && !rested;
  useEffect(() => {
    if (!settling) return;
    const done = setTimeout(() => setRested(true), MOTION.khanaFailRestMs + MOTION.winUnmountLagMs);
    return () => clearTimeout(done);
  }, [settling]);
  return (
    <>
      {layers.map(([name]) => (
        <G key={name}>
          {name === 'dim' && kitchen}
          {/* What never changes is drawn plain, so it is never faded into itself. */}
          {name === 'splats' && <P.KhanaLastLifeSplatsScene />}
          {name === 'heroBefore' && <P.KhanaLastLifeFloorLadleScene />}
          {settling && resting[name]}
          {name === 'ceiling' ? (
            <G transform={`translate(0 ${-ceilingRise})`}>{slot(name)}</G>
          ) : resting && name in resting ? (
            <G opacity={settling ? 0 : 1}>{slot(name)}</G>
          ) : (
            slot(name)
          )}
        </G>
      ))}
    </>
  );
}

/** The flop screen's picture, 366x220: the last frame, still, with more sky above it and the ceiling at its top. */
export function KhanaFlop() {
  return (
    <G transform="translate(0 20)">
      <P.KhanaFlopHeadroomScene />
      <P.KhanaCalmBackdropScene />
      <KhanaFail animate={false} reduced={false} kitchen={<P.KhanaCalmKitchenScene />} ceilingRise={20} />
    </G>
  );
}
