/**
 * The Khana game scene by danger stage (#248): a pressure cooker that gets angrier as lives are lost, with each
 * stage's cat, flames, steam, dal and hero from the ported mockups. Each stage loops steadily and a stage change
 * plays between two of them (design/source/KhanaStageMotion). The shared stage player draws it, over the
 * kitchen's own clock. Nothing changes size. A lost word (`out`) blows the cooker up (`./KhanaFail`, #249), an
 * Undo calms it (`./KhanaUndo`, #250), and a solved word turns the flame off and serves the dal (`./KhanaWin`).
 */
import { memo, useState, type ComponentType, type ReactNode } from 'react';

import { cooking } from '@/copy/strings';
import type { SceneFacts } from '@/game/chase';
import type { DangerStage } from '@/game/danger';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useUndoBeat, type SceneMoment } from '@/hooks/useSceneMoment';
import { MOTION } from '@/themes/motion';

import type { SceneProps } from '../../types';
import { steadyClock, type Loop, type Offset } from '../hero/motion';
import { drawn, saferThan, useStages, type Drawn, type StagedScene, type Travel } from '../hero/stages';
import { Still, type MoveProps } from '../move';
import * as P from '../ported';
import { KhanaFail } from './KhanaFail';
import { Hiss, HissProvider, KhanaUndo } from './KhanaUndo';
import { KhanaWin } from './KhanaWin';

type Slot = 'tint' | 'splats' | 'cat' | 'thali' | 'flames' | 'steam' | 'dal' | 'cooker' | 'effects' | 'floorLadle' | 'hero';
type Point = readonly [number, number];

const STILLS: Record<Drawn, Partial<Record<Slot, ComponentType<MoveProps>>> & { label: string }> = {
  calm: {
    cat: P.KhanaCalmCatScene,
    thali: P.KhanaCalmThaliScene,
    flames: P.KhanaCalmFlamesScene,
    steam: P.KhanaCalmSteamScene,
    cooker: P.KhanaCalmCookerScene,
    hero: P.KhanaCalmHeroScene,
    label: P.KhanaCalmSceneLabel,
  },
  uneasy: {
    cat: P.KhanaUneasyCatScene,
    thali: P.KhanaCalmThaliScene,
    flames: P.KhanaCalmFlamesScene,
    steam: P.KhanaUneasySteamScene,
    dal: P.KhanaUneasyDalScene,
    cooker: P.KhanaUneasyCookerScene,
    effects: P.KhanaUneasyEffectsScene,
    hero: P.KhanaUneasyHeroScene,
    label: P.KhanaUneasySceneLabel,
  },
  // The thali is off its hook: it is the hero's shield from here.
  danger: {
    splats: P.KhanaDangerSplatsScene,
    cat: P.KhanaDangerCatScene,
    flames: P.KhanaDangerFlamesScene,
    steam: P.KhanaDangerSteamScene,
    dal: P.KhanaDangerDalScene,
    cooker: P.KhanaDangerCookerScene,
    effects: P.KhanaDangerEffectsScene,
    hero: P.KhanaDangerHeroScene,
    label: P.KhanaDangerSceneLabel,
  },
  lastLife: {
    tint: P.KhanaLastLifeTintScene,
    splats: P.KhanaLastLifeSplatsScene,
    cat: P.KhanaLastLifeCatScene,
    flames: P.KhanaLastLifeFlamesScene,
    steam: P.KhanaLastLifeSteamScene,
    dal: P.KhanaLastLifeDalScene,
    cooker: P.KhanaLastLifeCookerScene,
    effects: P.KhanaDangerEffectsScene,
    floorLadle: P.KhanaLastLifeFloorLadleScene,
    hero: P.KhanaLastLifeHeroScene,
    label: P.KhanaLastLifeSceneLabel,
  },
};

const swing = (rotate: number, pivot: Point, cycles = 1, offset = 0): Loop => ({ shape: 'swing', rotate, pivot, cycles, offset });
const blink = (cycles: number): Loop => ({ shape: 'blink', opacity: -1, cycles });
/** A puff, drop or bead of sweat: it goes its way, thinning out, and starts again. */
const ramp = (dx: number, dy: number, cycles = 2, offset = 0): Loop => ({ shape: 'ramp', dx, dy, opacity: -1, cycles, offset });
const fade = (opacity: number, cycles = 2, offset = 0): Loop => ({ shape: 'breathe', opacity, cycles, offset });
const spurt = (opacity: number, offset = 0): Loop => ({ shape: 'breathe', opacity, dy: 2, cycles: 2, offset });
/** The whistle lifts. */
const whistle = (dy: number, cycles: number): Loop => ({ shape: 'breathe', dy, cycles });

/** Where the row of small flames swings: the middle of the burner's foot. */
const BASE: Point = [279, 144];
const POT: Point = [246, 137];
/** The lid's hinge, in the cooker's own space. */
const HINGE: Point = [34, -41];
const TAIL: Point = [33, 110];
const CAT_NECK: Point = [42, 97];

const flames = (cycles: number) => ({ flameA: swing(4, BASE, cycles), flameB: swing(-4, BASE, cycles, 0.4) });
/** An outer flame sways about its own foot, at `x` on the burner: about the burner's middle it would leave it. */
const lick = (rotate: number, x: number, offset = 0) => swing(rotate, [x, 144], 2, offset);
/** The taller flames that lick out past the burner from danger on. */
const bigFlames = { flameL: lick(11, 244), flameR: lick(-11, 315) };
const steam = (cycles: number) => ({ steamA: ramp(3, -10, cycles), steamB: ramp(4, -8, cycles, 0.5) });
const drops = (left: number, dy: number) => ({ dropA: ramp(left, dy), dropB: ramp(4, dy, 2, 0.5) });
const shakes = { shakeA: fade(-0.8), shakeB: fade(-0.8, 2, 0.5) };

/** The keys are the mockups' `data-move` names, and the pivots are in the art's coordinates. */
export const KHANA_LOOPS: StagedScene<Slot>['loops'] = {
  // He nods to the ladle and blinks, the steam curls and the cat's tail sways.
  calm: {
    periodMs: MOTION.khanaCalmLoopMs,
    parts: {
      ...steam(3),
      ...flames(8),
      weight: whistle(-1.5, 3),
      upper: swing(1.5, [166, 146], 3),
      head: swing(4, [166, 111], 3, 0.2),
      ladle: swing(5, [166, 114], 4),
      eyes: blink(3),
      scarf: swing(5, [166, 111], 3),
      cTail: swing(9, TAIL, 3),
      cEyes: blink(2),
      cHead: swing(2.5, CAT_NECK, 2),
    },
  },
  // The cooker rocks, the lid rattles, drops jump and he leans away, sweating.
  uneasy: {
    periodMs: MOTION.khanaUneasyLoopMs,
    parts: {
      ...steam(2),
      ...flames(4),
      cooker: swing(1, POT, 2),
      lid: swing(1, HINGE, 2, 0.25),
      weight: whistle(-2.5, 4),
      shakeA: fade(-0.8),
      ...drops(-5, 9),
      upper: swing(2, [160, 147]),
      head: swing(4, [163, 112], 1, 0.2),
      armL: swing(7, [163, 115], 2),
      ladle: swing(4, [163, 115], 2, 0.3),
      eyes: blink(1),
      scarf: swing(7, [164, 112], 2),
      sweat: ramp(0, 8),
      cTail: swing(9, TAIL, 2),
      cHead: swing(2.5, CAT_NECK),
      cEyes: blink(1),
    },
  },
  // Dal spurts, steam jets, and the thali and ladle shake.
  danger: {
    periodMs: MOTION.khanaDangerLoopMs,
    parts: {
      ...steam(2),
      jetA: ramp(-9, -5),
      ...flames(3),
      ...bigFlames,
      cooker: swing(1.6, POT, 2),
      lid: swing(2, HINGE, 2, 0.25),
      weight: whistle(-3, 2),
      spurtL: spurt(-0.7),
      ...drops(-6, 12),
      ...shakes,
      upper: swing(2.5, [147, 149], 2),
      head: swing(4, [154, 116], 2, 0.2),
      ladle: swing(8, [153, 119], 2),
      shield: swing(3, [153, 119], 2, 0.3),
      scarf: swing(8, [153, 116], 2),
      sweat: ramp(0, 8),
      cTail: swing(6, TAIL, 2),
      cHead: swing(2, CAT_NECK),
    },
  },
  // The lid claps, dal flies both sides, he shivers behind the thali and the cat trembles.
  lastLife: {
    periodMs: MOTION.khanaLastLifeLoopMs,
    parts: {
      ...steam(2),
      jetA: ramp(-9, -5),
      jetB: ramp(-8, -5, 2, 0.5),
      ...flames(2),
      flameL2: lick(11, 237, 0.3),
      flameR2: lick(-11, 322, 0.3),
      ...bigFlames,
      cooker: swing(2, POT, 2),
      lid: swing(3, HINGE, 2, 0.25),
      weight: whistle(-3, 2),
      spurtL: spurt(-0.6),
      spurtR: spurt(-0.6, 0.5),
      ...drops(-6, 12),
      ...shakes,
      hero: swing(1, [118, 184], 2),
      upper: { shape: 'breathe', dy: 1.5, cycles: 1 },
      head: swing(3, [137, 126], 2),
      shield: swing(2.5, [135, 129], 2, 0.3),
      scarf: swing(8, [136, 126], 2),
      sweat: ramp(0, 8),
      cTail: swing(4, TAIL, 2),
      cHead: { shape: 'swing', dx: 0.8, cycles: 2 },
    },
  },
};

/** How far from its drawn place each part of a stage's still starts, as that stage arrives. */
const ARRIVALS: Record<Drawn, Readonly<Record<string, Offset>>> = {
  calm: {},
  // The cooker tips onto one edge and he leans back.
  uneasy: {
    cooker: { rotate: 1.5, pivot: POT },
    lid: { rotate: 2, pivot: HINGE },
    upper: { rotate: 5, pivot: [160, 147] },
    ladle: { rotate: 14, pivot: [163, 115] },
    armL: { rotate: -22, pivot: [163, 115] },
  },
  // He swings the thali off its hook and over to the front.
  danger: {
    cooker: { rotate: 1.5, pivot: POT },
    lid: { rotate: 3, pivot: HINGE },
    upper: { dx: 6, rotate: 6, pivot: [147, 149] },
    shield: { rotate: -128, pivot: [153, 119] },
    ladle: { rotate: 28, pivot: [153, 119] },
    cTail: { rotate: 12, pivot: TAIL },
  },
  // He ducks and the ladle drops to the floor.
  lastLife: {
    cooker: { rotate: 1, pivot: POT },
    lid: { rotate: 4, pivot: HINGE },
    upper: { dx: 12, dy: -10, rotate: 5, pivot: [124, 156] },
    shield: { rotate: -10, pivot: [135, 129] },
    floorLadle: { dx: 50, dy: -82, rotate: 142, pivot: [56, 180] },
  },
};

/** Parts travel only when arriving from a safer stage. */
const arrive =
  (part: string): Travel =>
  (own, other) =>
    saferThan(other, own) ? ARRIVALS[own][part] : undefined;

const KHANA: StagedScene<Slot> = {
  id: 'khana',
  stills: STILLS,
  loops: KHANA_LOOPS,
  held: ['thali', 'flames', 'effects'],
  slowFades: ['tint', 'splats'],
  backFades: true,
  partTravel: Object.fromEntries(Object.values(ARRIVALS).flatMap((parts) => Object.keys(parts).map((part) => [part, arrive(part)]))),
  Move: Still,
  unhurried: true,
};

export const KHANA_KITCHEN_LOOPS: Readonly<Record<string, Loop>> = {
  starsA: fade(-0.6, 6),
  starsB: fade(-0.6, 8, 0.45),
  cityA: fade(-0.5, 4),
  cityB: fade(-0.5, 3, 0.5),
  // The ladle on the rail, on its hook.
  ladle2: swing(5, [102, 67], 6),
};

const Kitchen = steadyClock(MOTION.kitchenLoopMs, KHANA_KITCHEN_LOOPS);

/** The still kitchen wall, counter and stove. */
export const KhanaBackdrop = memo(function KhanaBackdrop() {
  return <P.KhanaCalmBackdropScene />;
});

/** What the scene is called to screen readers. */
export function khanaGameLabel(stage: DangerStage, facts?: SceneFacts): string {
  if (facts?.solved) return cooking.servedPicture;
  return stage === 'out' ? P.KhanaFlopSceneLabel : STILLS[drawn(stage)].label;
}

interface StagesProps {
  shown: Drawn;
  animate: boolean;
  reduced: boolean;
  /** The word is lost: the blast takes the stage's place. */
  blown?: boolean;
  kitchen: ReactNode;
}

/** The stage player stays on as the blast starts, so its loops can come to rest from where they are. */
function KhanaStages({ shown, animate, reduced, blown, kitchen }: StagesProps) {
  const slot = useStages(KHANA, shown, animate, reduced, 0, blown ? MOTION.khanaFailRestMs : undefined);
  if (blown) {
    const resting = { steamBefore: slot('steam'), dalBefore: slot('dal'), shakeLines: slot('effects') };
    return <KhanaFail animate={animate} reduced={reduced} kitchen={kitchen} resting={resting} />;
  }
  return (
    <>
      {slot('tint')}
      {kitchen}
      {slot('splats')}
      {slot('cat')}
      {slot('thali')}
      {slot('flames')}
      {slot('steam')}
      {slot('dal')}
      {slot('cooker')}
      <Hiss />
      {slot('effects')}
      {slot('floorLadle')}
      {slot('hero')}
    </>
  );
}

interface Undo {
  /** Which Undo on this word it is, so the next one plays afresh. */
  n: number;
  from: Drawn;
  to: Drawn;
}

/** The Undo playing now, or null. It ends on time, and at once on the next guess. */
function useUndo(stage: DangerStage, moment?: SceneMoment): Undo | null {
  const undos = moment?.undos ?? 0;
  const n = useUndoBeat(undos, MOTION.khanaUndoMs);
  // `from` is the stage the latest Undo started at.
  const [seen, setSeen] = useState({ stage, undos, from: stage });
  if (seen.stage !== stage || seen.undos !== undos) setSeen({ stage, undos, from: undos > seen.undos ? seen.stage : seen.from });
  return n && moment?.undone ? { n, from: drawn(seen.from), to: drawn(stage) } : null;
}

interface ArtProps extends Pick<SceneProps, 'stage' | 'animate'> {
  /** The Undo that is stepping the stage back. */
  back: Undo | null;
  solved: boolean;
  /** It was solved while on screen, so the win plays. */
  won: boolean;
}

/**
 * Only the stage, an Undo that steps it back and a solve change the picture, and `animate` matters only as the
 * stage does, so a guess that keeps the stage doesn't re-render the art. `out` draws as the last life does until
 * its blast, so the stage is compared as it is.
 */
const KhanaArt = memo(
  function KhanaArt({ stage, animate, back, solved, won }: ArtProps) {
    const reduced = useReduceMotion();
    const kitchen = <P.KhanaCalmKitchenScene Move={Kitchen.Move} />;
    return (
      <Kitchen.Clock running={!reduced}>
        {solved ? (
          <KhanaWin stills={STILLS} from={drawn(stage)} animate={won} reduced={reduced} kitchen={kitchen} />
        ) : back ? (
          <KhanaUndo key={back.n} stills={STILLS} from={back.from} to={back.to} kitchen={kitchen} />
        ) : (
          <KhanaStages shown={drawn(stage)} animate={animate} reduced={reduced} blown={stage === 'out'} kitchen={kitchen} />
        )}
      </Kitchen.Clock>
    );
  },
  (was, next) => was.stage === next.stage && was.back?.n === next.back?.n && was.solved === next.solved && was.won === next.won,
);

export function KhanaGame({ stage, animate, facts, moment }: SceneProps) {
  const reduced = useReduceMotion();
  const newest = useUndo(stage, moment);
  const undo = reduced ? null : newest;
  const stepped = undo && undo.from !== undo.to ? undo : null;
  return (
    <HissProvider value={undo && !stepped ? undo.n : 0}>
      <KhanaArt stage={stage} animate={animate} back={stepped} solved={!!facts?.solved} won={!!moment?.solvedFrom} />
    </HissProvider>
  );
}
