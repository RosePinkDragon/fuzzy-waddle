/**
 * The Safar game scene by danger stage (#118, #213): the rope bridge over the gorge, with each stage's friends,
 * deck, goat and hero from the ported mockups. Each stage loops steadily and a stage change plays between two of
 * them (design/source/SafarStageMotion). The shared stage player draws it, over the valley's own clock
 * (`SafarValley`). At `out` the fall plays in the stages' place (`SafarFail`, #215), over the same valley.
 */
import { memo, type ComponentType } from 'react';

import type { DangerStage } from '@/game/danger';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { MOTION } from '@/themes/motion';

import type { SceneProps } from '../../types';
import type { Loop, Offset } from '../hero/motion';
import { useStages, type Drawn, type StagedScene, type Travel } from '../hero/stages';
import { Still, type MoveProps } from '../move';
import * as P from '../ported';
import { SafarFail } from './SafarFail';
import { ValleyClock, ValleyMove } from './SafarValley';

type Slot = 'tint' | 'friends' | 'deck' | 'ledge' | 'wreckL' | 'wreckR' | 'rail' | 'goat' | 'hero' | 'hole' | 'effects';
type Point = readonly [number, number];

const STILLS: Record<Drawn, Partial<Record<Slot, ComponentType<MoveProps>>> & { label: string }> = {
  calm: {
    friends: P.SafarCalmFriendsScene,
    deck: P.SafarCalmDeckScene,
    rail: P.SafarCalmRailScene,
    goat: P.SafarCalmGoatScene,
    hero: P.SafarCalmHeroScene,
    label: P.SafarCalmSceneLabel,
  },
  uneasy: {
    friends: P.SafarUneasyFriendsScene,
    deck: P.SafarUneasyDeckScene,
    rail: P.SafarUneasyRailScene,
    goat: P.SafarUneasyGoatScene,
    hero: P.SafarUneasyHeroScene,
    label: P.SafarUneasySceneLabel,
  },
  danger: {
    friends: P.SafarDangerFriendsScene,
    deck: P.SafarDangerDeckScene,
    rail: P.SafarDangerRailScene,
    goat: P.SafarDangerGoatScene,
    hero: P.SafarDangerHeroScene,
    hole: P.SafarDangerHoleScene,
    effects: P.SafarDangerEffectsScene,
    label: P.SafarDangerSceneLabel,
  },
  // The deck has given way: a stub of it, the two halves that hang, and the rope he holds.
  lastLife: {
    tint: P.SafarLastLifeTintScene,
    friends: P.SafarLastLifeFriendsScene,
    ledge: P.SafarLastLifeLedgeScene,
    wreckL: P.SafarLastLifeWreckLScene,
    wreckR: P.SafarLastLifeWreckRScene,
    rail: P.SafarLastLifeRailScene,
    goat: P.SafarLastLifeGoatScene,
    hero: P.SafarLastLifeHeroScene,
    effects: P.SafarLastLifeEffectsScene,
    label: P.SafarLastLifeSceneLabel,
  },
};

const swing = (rotate: number, pivot: Point, cycles = 1, offset = 0): Loop => ({ shape: 'swing', rotate, pivot, cycles, offset });
const nod = (rotate: number, pivot: Point, cycles = 1): Loop => ({ shape: 'breathe', rotate, pivot, cycles });

// Where the goat's neck, jaw and tail join it, in its own coordinates.
const NECK: Point = [11, -22];
const CHIN: Point = [19, -31];
const RUMP: Point = [-14, -24];

/** The calm bridge sways, and his feet with it. */
const sway: Loop = { shape: 'swing', dy: 1.2, cycles: 3 };
const bob = (cycles: number): Loop => ({ shape: 'breathe', dy: -2, cycles });
/** Wind: the streaks drift and thin out. */
const wind = (cycles: number): Loop => ({ shape: 'breathe', dx: -14, opacity: -0.8, cycles });

/** Where each hanging half of the deck, and each loose plank, is tied. */
const LEFT_TIE: Point = [117, 152];
const RIGHT_TIE: Point = [298, 149];
const PLANK: Point = [228, 165];
const PLANK_2: Point = [142, 166];

/**
 * The keys are the mockups' `data-move` names. Pivots are in the art's coordinates; the goat's are in its own.
 * Every part turns, shifts or fades: nothing changes size.
 */
export const SAFAR_LOOPS: StagedScene<Slot>['loops'] = {
  // He waves and breathes, the goat munches and wags, and his friends bob.
  calm: {
    periodMs: MOTION.safarCalmLoopMs,
    parts: {
      deck: sway,
      rail: sway,
      hero: sway,
      upper: { shape: 'breathe', dy: 1.4, cycles: 3 },
      wave: swing(13, [188, 103], 4),
      scarf: swing(6, [192, 100], 4),
      eyes: { shape: 'blink', opacity: -1, cycles: 3 },
      gHead: nod(16, NECK, 4),
      jaw: swing(8, CHIN, 8),
      tail: swing(16, RUMP, 6),
      palA: bob(3),
      palB: bob(4),
    },
  },
  // His arms balance and he tips about his feet, a loose plank swings and the goat noses the rope.
  uneasy: {
    periodMs: MOTION.safarUneasyLoopMs,
    parts: {
      hero: swing(3, [186, 168]),
      armL: swing(11, [190, 109]),
      armR: swing(11, [190, 109]),
      scarf: swing(8, [194, 106], 2),
      dangle: swing(14, PLANK),
      gHead: swing(6, NECK, 2),
    },
  },
  // A leg through the bridge, two planks swinging, and the goat tugs and chews.
  danger: {
    periodMs: MOTION.safarDangerLoopMs,
    parts: {
      legD: swing(15, [187, 142], 2),
      scarf: swing(10, [196, 108], 2),
      dangle: swing(18, [228, 166]),
      dangle2: swing(-18, PLANK_2),
      gHead: swing(7, NECK, 2),
      jaw: nod(10, CHIN, 2),
      windA: wind(2),
    },
  },
  // He swings from the rope and kicks while it quivers, the wreck sways and the goat gnaws.
  lastLife: {
    periodMs: MOTION.safarLastLifeLoopMs,
    parts: {
      // Between his hands.
      hero: swing(5, [186, 114]),
      legL: swing(14, [181, 166], 2),
      legR: swing(14, [181, 166], 2, 0.5),
      scarf: swing(10, [190, 137], 2),
      rail: { shape: 'swing', dy: 0.8, cycles: 2 },
      wreckL: swing(4, LEFT_TIE),
      wreckR: swing(-4, RIGHT_TIE),
      gHead: swing(9, NECK, 2),
      jaw: nod(12, CHIN, 2),
      windA: wind(2),
    },
  },
};

/** Where the goat stands in each still. In calm he faces the other way, so he crossfades as he turns round. */
const GOAT: Record<Drawn, Point | null> = { calm: null, uneasy: [36, 146], danger: [76, 147], lastLife: [92, 150] };

/** Where the hero's hips are in each still. */
const HIPS: Record<Drawn, Point> = { calm: [186, 136], uneasy: [186, 140], danger: [187, 142], lastLife: [181, 166] };

const shift = (here: Point, there: Point): Offset => ({ dx: there[0] - here[0], dy: there[1] - here[1] });

/** A loose plank drops out of the deck as it comes: at calm it still lies flat, `flat` degrees back. */
const drop =
  (pivot: Point, flat: number, whole: readonly Drawn[]): Travel =>
  (_own, other) =>
    whole.includes(other) ? { rotate: flat, pivot } : undefined;

/** A half of the deck falls from where it lay, `up` degrees back, into the last life. */
const fall =
  (pivot: Point, up: number): Travel =>
  (_own, other) =>
    other === 'lastLife' ? undefined : { rotate: up, pivot };

const SAFAR: StagedScene<Slot> = {
  id: 'safar',
  stills: STILLS,
  loops: SAFAR_LOOPS,
  // Only into and out of the last life: he drops to the rope. Between the others his feet stay on the deck.
  heroTravel: (own, other) => (own === 'lastLife' || other === 'lastLife' ? shift(HIPS[own], HIPS[other]) : undefined),
  partTravel: {
    goat: (own, other) => {
      const here = GOAT[own];
      const there = GOAT[other];
      return here && there ? shift(here, there) : undefined;
    },
    dangle: drop(PLANK, -76, ['calm']),
    dangle2: drop(PLANK_2, 70, ['calm', 'uneasy']),
    wreckL: fall(LEFT_TIE, -50),
    wreckR: fall(RIGHT_TIE, 36),
  },
  Move: Still,
};

/** What the scene is called to screen readers. */
export function safarGameLabel(stage: DangerStage): string {
  return stage === 'out' ? P.SafarFlopSceneLabel : STILLS[stage].label;
}

function SafarStages({ shown, animate, reduced }: { shown: Drawn; animate: boolean; reduced: boolean }) {
  const slot = useStages(SAFAR, shown, animate, reduced);
  return (
    <>
      {slot('tint')}
      {slot('friends')}
      <P.SafarCalmFlagsScene Move={ValleyMove} />
      {slot('deck')}
      {slot('ledge')}
      {slot('wreckL')}
      {slot('wreckR')}
      {slot('rail')}
      <P.SafarCalmPostsScene />
      {slot('goat')}
      {slot('hero')}
      {slot('hole')}
      {slot('effects')}
    </>
  );
}

/**
 * Only the stage changes the picture, and `animate` matters only as it does, so a guess that keeps the stage
 * doesn't re-render the art.
 */
const SafarArt = memo(
  function SafarArt({ stage, animate }: Pick<SceneProps, 'stage' | 'animate'>) {
    const reduced = useReduceMotion();
    return (
      <ValleyClock running={!reduced}>
        <P.SafarCalmValleyScene Move={ValleyMove} />
        {stage === 'out' ? (
          <SafarFail animate={animate} reduced={reduced} flags={<P.SafarCalmFlagsScene Move={ValleyMove} />} />
        ) : (
          <SafarStages shown={stage} animate={animate} reduced={reduced} />
        )}
        <P.SafarCalmLowcloudScene Move={ValleyMove} />
      </ValleyClock>
    );
  },
  (was, next) => was.stage === next.stage,
);

export function SafarGame({ stage, animate }: SceneProps) {
  return <SafarArt stage={stage} animate={animate} />;
}
