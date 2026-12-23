/**
 * Safar's fall (#215): design/source/SafarFailBeat on the frame player, with the in-between motion of the
 * approved preview. The goat on the cliff pulls the rope off, the planks and his bag fly, he runs on thin air
 * and drops straight out of sight, and his ghost rises. It ends as `flopDelayMs('safar')` does, and the flop
 * screen is the last frame 20 units lower (design/source/SafarFlop), so a run that was already lost shows
 * that frame still. Everything moves at full size: nothing is scaled.
 */
import type { ComponentType, ReactNode } from 'react';
import { G, Path } from 'react-native-svg';

import { MOTION, SAFAR_FALL_TIMES } from '@/themes/motion';

import { framesOf, useFrames, type FrameBeat } from '../hero/frames';
import { inTrack, warpLayers, type ChannelTrack, type Stop, type Track } from '../hero/tracks';
import { Still, type MoveProps } from '../move';
import * as P from '../ported';
import { NECK } from './SafarUndo';

type Tracks = Readonly<Record<string, Track>>;

export interface Layer {
  Art: ComponentType<MoveProps>;
  /** Keyed by the art's `data-move` names, on the beat's clock. */
  tracks: Tracks;
}

/** A variant of a part, in the art for part of the beat: from `from` ms until `until`, or to the end. */
const during = (from: number, until?: number): Stop[] => {
  const on: Stop[] = from === 0 ? [[0, 1]] : [[0, 0], [from, 1, 'step']];
  return until === undefined ? on : [...on, [until, 0, 'step']];
};

/** The friends hop twice, one after the other. */
const hops = (first: number, second: number): Track => ({
  keys: [
    [first, {}],
    [first + 90, { y: -7 }, 'out'],
    [first + 190, {}, 'in'],
    [second, {}],
    [second + 70, { y: -5 }, 'out'],
    [second + 160, {}, 'in'],
  ],
});

/**
 * A plank is drawn at the origin: it starts where the last life left it and spins away under the scene. Once
 * out of view it is hidden, so it never settles on show away from where it is drawn (`../hero/motion`).
 */
function plank(x: [number, number], y: [number, number, number], r: [number, number], apex: number, gone: number): ChannelTrack {
  return {
    channels: {
      x: [[100, x[0]], [gone, x[1]]],
      y: [[100, y[0]], [apex, y[1], 'out'], [gone, y[2], 'in']],
      r: [[100, r[0]], [gone, r[1]]],
      o: during(0, gone),
    },
  };
}

/** The legs and arms swing as he runs on air, and settle as he drops. */
const flail = (pivot: readonly [number, number], reach: number, step: number, turns: number, rest: number): ChannelTrack => ({
  pivot,
  channels: {
    r: [
      [100, 0],
      ...Array.from({ length: turns }, (_, i): Stop => [100 + step * (i + 1), i % 2 ? -reach : reach, 'inOut']),
      [520, rest, 'inOut'],
    ],
  },
});
const HIPS = [184, 170] as const;
const SHOULDERS = [186, 139] as const;
const LIMB_TRACKS: Tracks = {
  legR: flail(HIPS, 30, 64, 5, 9),
  legL: flail(HIPS, -30, 64, 5, -9),
  armR: flail(SHOULDERS, 22, 80, 4, 6.6),
  armL: flail(SHOULDERS, -22, 80, 4, -6.6),
};

/** He kicks up as the rope goes, hangs on nothing, and drops straight out. Only his height changes much. */
const running = (from: number, until: number): Tracks => ({
  hero: {
    pivot: [186, 150],
    channels: {
      o: during(from, until),
      y: [[100, 3], [230, -20, 'out'], [420, -17, 'inOut'], [770, 115, 'in']],
      r: [[100, 0], [260, -4, 'inOut'], [420, 3, 'inOut'], [770, 0, 'inOut']],
    },
  },
  ...LIMB_TRACKS,
});

function Tint({ Move = Still }: MoveProps) {
  return (
    <Move name="tint">
      <P.SafarLastLifeTintScene />
    </Move>
  );
}

/** A beat of dust where he went (from the approved preview; no storyboard frame catches it). */
function Dust({ Move = Still }: MoveProps) {
  return (
    <Move name="dust">
      <Path d="M172 196h34v8h-34zM178 191h20v6h-20zM164 199h8v5h-8zM206 198h9v6h-9z" fill="#E8D3B0" />
    </Move>
  );
}

/** The goat's two heads, each a whole picture that shows for part of the beat. */
const PullingHead = inTrack('goatHead', P.SafarLastLifeGoatHeadScene);
const StaringHead = inTrack('goatHead', P.SafarFailSnapGoatHeadScene);

/** The rope that whips free, post to goat (`railL`), stays in every rope from the snap on. */
const rope = (from: number, until: number | undefined, track: ChannelTrack): Tracks => ({
  railL: { channels: { o: during(from, until) } },
  rail: { pivot: track.pivot, channels: { ...track.channels, o: during(from, until) } },
});
const ROPE_POST = [329, 106] as const;

/**
 * What changes in the fall, in drawing order. A part that looks different later is a layer of its own, and
 * its track shows one at a time. The wrecks are drawn as they end up hanging, so their turns count down to 0.
 */
const DRAWN_LAYERS = {
  // The last life's red sky fades as he goes.
  tint: { Art: Tint, tracks: { tint: { keys: [[700, {}], [950, { o: 0 }]] } } },
  wreckL: {
    Art: P.SafarFailOutWreckLScene,
    tracks: {
      wreckL: {
        pivot: [76, 149],
        keys: [[100, { r: -30 }], [250, { r: -54 }, 'out'], [450, { r: 14 }, 'inOut'], [660, { r: -4 }, 'inOut'], [900, {}, 'inOut']],
      },
    },
  },
  wreckR: {
    Art: P.SafarFailOutWreckRScene,
    tracks: {
      wreckR: {
        pivot: [298, 149],
        keys: [[100, { r: 30 }], [250, { r: 54 }, 'out'], [450, { r: -14 }, 'inOut'], [660, { r: 4 }, 'inOut'], [900, {}, 'inOut']],
      },
    },
  },
  // The last thread, the rope that whips free, and how it hangs.
  railHeld: { Art: P.SafarLastLifeRailScene, tracks: { rail: { channels: { o: during(0, 100), y: [[0, 0], [100, 2, 'in']] } } } },
  railSnapped: {
    Art: P.SafarFailSnapRailScene,
    tracks: rope(100, 520, { pivot: ROPE_POST, channels: { r: [[100, 0], [230, 14, 'out'], [520, -54, 'in']] } }),
  },
  railHanging: {
    Art: P.SafarFailOutRailScene,
    tracks: rope(520, undefined, { pivot: ROPE_POST, channels: { r: [[520, -4], [660, 3, 'out'], [800, -1, 'inOut'], [900, 0, 'inOut']] } }),
  },
  friends: { Art: P.SafarFailHangFriendsScene, tracks: { palA: hops(100, 520), palB: hops(130, 560), palC: hops(160, 600) } },
  // The goat stays on its cliff: it pulls the rope, then stares with the end of it in its mouth.
  goatPulls: { Art: PullingHead, tracks: { goatHead: { channels: { o: during(0, 100) } } } },
  goatStares: {
    Art: StaringHead,
    tracks: {
      goatHead: { channels: { o: during(100) } },
      gHead: { pivot: NECK, channels: { r: [[100, 8], [190, -12, 'out'], [330, 3, 'inOut'], [460, 0, 'inOut']] } },
    },
  },
  planks: {
    Art: P.SafarFailHangPlanksScene,
    tracks: {
      plank1: plank([83, 90], [154, 92, 215], [40, -340], 318.4, 620),
      plank2: plank([94, 112], [163, 74, 215], [42, 462], 328.9, 645),
      plank3: plank([105, 130], [173, 112, 215], [48, -332], 339.4, 670),
      plank8: plank([113, 124], [184, 100, 215], [62, 442], 349.9, 695),
      plank4: plank([291, 262], [154, 70, 215], [-40, 380], 349.9, 695),
      plank5: plank([280, 238], [163, 96, 215], [-42, -422], 360.4, 720),
      plank6: plank([269, 216], [173, 80, 215], [-48, 372], 370.9, 745),
      plank7: plank([261, 250], [184, 118, 215], [-62, -442], 381.4, 770),
    },
  },
  snap: {
    Art: P.SafarFailSnapSnapScene,
    tracks: { snap: { channels: { o: [[0, 0], [100, 1, 'step'], [180, 1], [270, 0]] } } },
  },
  heroHang: { Art: P.SafarFailHangHeroScene, tracks: { hero: { channels: { o: during(0, 100), y: [[0, 0], [100, 3, 'in']] } } } },
  bagFly: {
    Art: P.SafarFailSnapBagScene,
    tracks: {
      bag: {
        channels: {
          o: during(100, 640),
          x: [[100, 174], [640, 276]],
          y: [[100, 150], [300, 86, 'out'], [640, 184, 'in']],
          r: [[100, -6], [640, 374]],
        },
      },
    },
  },
  // Wide-eyed, then eyes shut tight: the same run and drop.
  heroRun: { Art: P.SafarFailSnapHeroScene, tracks: running(100, 410) },
  heroDrop: { Art: P.SafarFailDropHeroScene, tracks: running(410, 770) },
  bagCaught: {
    Art: P.SafarFailOutBagScene,
    tracks: { bag: { pivot: [283, 164], channels: { o: during(640), r: [[640, 16], [770, -9, 'inOut'], [900, 0, 'inOut']] } } },
  },
  dust: { Art: Dust, tracks: { dust: { channels: { o: [[770, 0], [830, 0.9], [980, 0]], y: [[770, 8], [980, -6, 'out']] } } } },
  ghost: {
    Art: P.SafarFailOutGhostScene,
    tracks: {
      ghost: {
        channels: {
          o: during(850),
          x: [[850, 0], [960, 3, 'inOut'], [1080, -2, 'inOut'], [1200, 0, 'inOut']],
          y: [[850, 95], [1200, 0, 'out']],
        },
      },
    },
  },
} satisfies Record<string, Layer>;

type Slot = keyof typeof DRAWN_LAYERS;

/** The times above are the storyboard's 1200ms. These are as played (#236). */
export const FALL_LAYERS = warpLayers<Slot, Layer>(DRAWN_LAYERS, SAFAR_FALL_TIMES);

const layers = Object.entries(FALL_LAYERS) as [Slot, Layer][];
const bySlot = <T,>(of: (layer: Layer) => T) => Object.fromEntries(layers.map(([slot, layer]) => [slot, of(layer)])) as Record<Slot, T>;

/** One frame, with every layer on through it: the tracks do the rest. */
const FALL: FrameBeat<'beat', Slot> = {
  id: 'safar-fall',
  frames: framesOf<'beat'>([{ frame: 'beat', share: 1 }]),
  art: { beat: {} },
  cast: bySlot((layer) => layer.Art),
  castTracks: bySlot((layer) => layer.tracks),
  ms: MOTION.safarFailBeatMs,
  holdMs: MOTION.failHoldReducedMs,
  Move: Still,
};

interface SafarFailProps {
  animate: boolean;
  reduced: boolean;
  /** The stages' prayer flags, which hang between the sky's tint and the ropes. */
  flags: ReactNode;
}

export function SafarFail({ animate, reduced, flags }: SafarFailProps) {
  const slot = useFrames(FALL, animate, reduced);
  return (
    <>
      {layers.map(([name]) => (
        <G key={name}>
          {slot(name)}
          {name === 'tint' && flags}
          {/* His body never changes, so it is never faded into itself. */}
          {name === 'friends' && <P.SafarCalmGoatScene />}
          {name === 'railHanging' && <P.SafarCalmPostsScene />}
        </G>
      ))}
    </>
  );
}

/** The flop screen's picture, 366x220: the last frame, still, with more sky above it and the train parked. */
export function SafarFlop() {
  return (
    <>
      <P.SafarFlopHeadroomScene />
      <G transform="translate(0 20)">
        <P.SafarCalmBackdropScene />
        <P.SafarCalmValleyScene />
        <SafarFail animate={false} reduced={false} flags={<P.SafarCalmFlagsScene />} />
        <P.SafarCalmLowcloudScene />
      </G>
    </>
  );
}
