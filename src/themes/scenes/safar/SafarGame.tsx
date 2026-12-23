/**
 * The Safar game scene by danger stage (#118, #213): the rope bridge over the gorge, with each stage's friends,
 * deck, goat and hero from the ported mockups. Each stage loops steadily and a stage change plays between two of
 * them (design/source/SafarStageMotion). The shared stage player draws it, over the valley's own clock
 * (`SafarValley`). At `out` the fall plays in the stages' place (`SafarFail`, #215), over the same valley, an
 * Undo mends the bridge there too (`SafarUndo`, #216), and a solved word gets him home (`SafarWin`, #217).
 */
import { memo, useState, type ComponentType } from 'react';

import { crossing } from '@/copy/strings';
import type { SceneFacts } from '@/game/chase';
import type { DangerStage } from '@/game/danger';
import { useUndoBeat, type SceneMoment } from '@/hooks/useSceneMoment';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { MOTION } from '@/themes/motion';

import type { SceneProps } from '../../types';
import type { Loop, Offset } from '../hero/motion';
import { drawn, useStages, type Drawn, type StagedScene, type Travel } from '../hero/stages';
import { Still, type MoveProps } from '../move';
import * as P from '../ported';
import { SafarFail } from './SafarFail';
import { CHIN, HIPS, NECK, RUMP, SafarUndo } from './SafarUndo';
import { ValleyClock, ValleyMove } from './SafarValley';
import { SafarWin } from './SafarWin';

type Slot = 'tint' | 'friends' | 'deck' | 'wreckL' | 'wreckR' | 'rail' | 'goat' | 'goatHead' | 'hero' | 'effects';
type Point = readonly [number, number];

const STILLS: Record<Drawn, Partial<Record<Slot, ComponentType<MoveProps>>> & { label: string }> = {
  calm: {
    friends: P.SafarCalmFriendsScene,
    deck: P.SafarCalmDeckScene,
    rail: P.SafarCalmRailScene,
    goat: P.SafarCalmGoatScene,
    goatHead: P.SafarCalmGoatHeadScene,
    hero: P.SafarCalmHeroScene,
    label: P.SafarCalmSceneLabel,
  },
  uneasy: {
    friends: P.SafarUneasyFriendsScene,
    deck: P.SafarUneasyDeckScene,
    rail: P.SafarUneasyRailScene,
    goat: P.SafarCalmGoatScene,
    goatHead: P.SafarUneasyGoatHeadScene,
    hero: P.SafarUneasyHeroScene,
    label: P.SafarUneasySceneLabel,
  },
  danger: {
    friends: P.SafarDangerFriendsScene,
    deck: P.SafarDangerDeckScene,
    rail: P.SafarDangerRailScene,
    goat: P.SafarCalmGoatScene,
    goatHead: P.SafarDangerGoatHeadScene,
    hero: P.SafarDangerHeroScene,
    effects: P.SafarDangerEffectsScene,
    label: P.SafarDangerSceneLabel,
  },
  // The deck has given way: the two halves that hang from the cliffs, and the rope he holds.
  lastLife: {
    tint: P.SafarLastLifeTintScene,
    friends: P.SafarLastLifeFriendsScene,
    wreckL: P.SafarLastLifeWreckLScene,
    wreckR: P.SafarLastLifeWreckRScene,
    rail: P.SafarLastLifeRailScene,
    goat: P.SafarCalmGoatScene,
    goatHead: P.SafarLastLifeGoatHeadScene,
    hero: P.SafarLastLifeHeroScene,
    effects: P.SafarLastLifeEffectsScene,
    label: P.SafarLastLifeSceneLabel,
  },
};

const swing = (rotate: number, pivot: Point, cycles = 1, offset = 0): Loop => ({ shape: 'swing', rotate, pivot, cycles, offset });
const nod = (rotate: number, pivot: Point, cycles = 1): Loop => ({ shape: 'breathe', rotate, pivot, cycles });

/** The calm bridge sways, and his feet with it. */
const sway: Loop = { shape: 'swing', dy: 1.2, cycles: 3 };
const bob = (cycles: number): Loop => ({ shape: 'breathe', dy: -2, cycles });
/** Wind: the streaks drift and thin out. */
const wind = (cycles: number): Loop => ({ shape: 'breathe', dx: -14, opacity: -0.8, cycles });

/** Where each hanging half of the deck, and each loose plank, is tied. */
const LEFT_TIE: Point = [76, 149];
const RIGHT_TIE: Point = [298, 149];
const PLANK: Point = [228, 165];
const PLANK_2: Point = [142, 166];
/** Danger's first loose plank hangs from the broken end of the floor's right half. */
const SNAPPED_END: Point = [242.5, 161];

/**
 * The keys are the mockups' `data-move` names. Pivots are in the art's coordinates; the goat's are in its own.
 * Every part turns, shifts or fades: nothing changes size.
 */
export const SAFAR_LOOPS: StagedScene<Slot>['loops'] = {
  // He waves and breathes, the goat grazes and wags, and his friends bob.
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
      gHead: nod(4, NECK, 4),
      jaw: swing(8, CHIN, 4),
      tail: swing(16, RUMP, 6),
      palA: bob(3),
      palB: bob(4),
    },
  },
  // His arms balance and he tips about his feet, a loose plank swings and the goat grazes on.
  uneasy: {
    periodMs: MOTION.safarUneasyLoopMs,
    parts: {
      hero: swing(3, [186, 168]),
      armL: swing(11, [190, 109]),
      armR: swing(11, [190, 109]),
      scarf: swing(8, [194, 106], 2),
      dangle: swing(14, PLANK),
      gHead: nod(4, NECK, 2),
      jaw: swing(8, CHIN, 2),
    },
  },
  // A leg through the bridge, two planks swinging, and the goat eyes the rope and licks its lips.
  danger: {
    periodMs: MOTION.safarDangerLoopMs,
    parts: {
      legD: swing(15, [187, 142], 2),
      scarf: swing(10, [196, 108], 2),
      dangle: swing(18, SNAPPED_END),
      dangle2: swing(-18, PLANK_2),
      gHead: swing(2, NECK),
      jaw: nod(6, CHIN, 2),
      windA: wind(2),
    },
  },
  // He swings from the rope and kicks while it quivers, the wreck sways and the goat pulls the rope.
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
      gHead: swing(4, NECK, 2),
      tail: swing(16, RUMP, 2),
      windA: wind(2),
    },
  },
};

const shift = (here: Point, there: Point): Offset => ({ dx: there[0] - here[0], dy: there[1] - here[1] });

/** A loose plank drops out of the deck as it comes: at calm it still lies flat, `flat` degrees back. */
const drop =
  (pivot: Point, flat: number, whole: readonly Drawn[]): Travel =>
  (_own, other) =>
    whole.includes(other) ? { rotate: flat, pivot } : undefined;

/** The head lifts from its grass into danger, and reaches out from behind to take the rope on the last life. */
const head: Travel = (own, other) => {
  if (own === 'danger' && (other === 'calm' || other === 'uneasy')) return { rotate: 35, pivot: NECK };
  return own === 'lastLife' && other !== 'lastLife' ? { rotate: -25, pivot: NECK } : undefined;
};

/** The floor snaps and the plank on its right half swings down; from calm, the uneasy one drops out too. */
const dangle: Travel = (own, other) => {
  if (own === 'danger') return other === 'calm' || other === 'uneasy' ? { rotate: 40, pivot: SNAPPED_END } : undefined;
  return other === 'calm' ? { rotate: -76, pivot: PLANK } : undefined;
};

/** A half of the deck falls from where it lay, `up` degrees back, into the last life. */
const fall =
  (pivot: Point, up: number): Travel =>
  (_own, other) =>
    other === 'lastLife' ? undefined : { rotate: up, pivot };

const SAFAR: StagedScene<Slot> = {
  id: 'safar',
  stills: STILLS,
  loops: SAFAR_LOOPS,
  // The goat's body is one picture in every stage: crossfaded with itself it would look see-through.
  held: ['goat'],
  // Only into and out of the last life: he drops to the rope. Between the others his feet stay on the deck.
  heroTravel: (own, other) => (own === 'lastLife' || other === 'lastLife' ? shift(HIPS[own], HIPS[other]) : undefined),
  partTravel: {
    dangle,
    gHead: head,
    dangle2: drop(PLANK_2, 70, ['calm', 'uneasy']),
    wreckL: fall(LEFT_TIE, -50),
    wreckR: fall(RIGHT_TIE, 36),
  },
  Move: Still,
  unhurried: true,
};

/** What the scene is called to screen readers. */
export function safarGameLabel(stage: DangerStage, facts?: SceneFacts): string {
  if (facts?.solved) return crossing.homePicture;
  return stage === 'out' ? P.SafarFlopSceneLabel : STILLS[stage].label;
}

function SafarStages({ shown, animate, reduced }: { shown: Drawn; animate: boolean; reduced: boolean }) {
  const slot = useStages(SAFAR, shown, animate, reduced);
  return (
    <>
      {slot('tint')}
      <P.SafarCalmFlagsScene Move={ValleyMove} />
      {slot('deck')}
      {slot('wreckL')}
      {slot('wreckR')}
      {slot('rail')}
      <P.SafarCalmPostsScene />
      {slot('friends')}
      {slot('goat')}
      {slot('goatHead')}
      {slot('hero')}
      {slot('effects')}
    </>
  );
}

interface Repair {
  /** Which Undo on this word it is, so the next one plays afresh. */
  n: number;
  from: Drawn;
  to: Drawn;
}

/** The Undo repair playing now, or null. It ends on time, and at once on the next guess. */
function useRepair(stage: DangerStage, moment?: SceneMoment): Repair | null {
  const undos = moment?.undos ?? 0;
  const n = useUndoBeat(undos, MOTION.reliefMs);
  // `from` is the stage the latest Undo started at.
  const [seen, setSeen] = useState({ stage, undos, from: stage });
  if (seen.stage !== stage || seen.undos !== undos) setSeen({ stage, undos, from: undos > seen.undos ? seen.stage : seen.from });
  return n && moment?.undone ? { n, from: drawn(seen.from), to: drawn(stage) } : null;
}

interface ArtProps extends Pick<SceneProps, 'stage' | 'animate'> {
  repair: Repair | null;
  solved: boolean;
  /** It was solved while on screen, so the win plays. */
  won: boolean;
}

/**
 * Only the stage, an Undo and a solve change the picture, and `animate` matters only as the stage does, so a
 * guess that keeps the stage doesn't re-render the art.
 */
const SafarArt = memo(
  function SafarArt({ stage, animate, repair, solved, won }: ArtProps) {
    const reduced = useReduceMotion();
    const flags = <P.SafarCalmFlagsScene Move={ValleyMove} />;
    return (
      <ValleyClock running={!reduced}>
        <P.SafarCalmValleyScene Move={ValleyMove} />
        {stage === 'out' ? (
          <SafarFail animate={animate} reduced={reduced} flags={flags} />
        ) : solved ? (
          <SafarWin stills={STILLS} from={drawn(stage)} animate={won} reduced={reduced} flags={flags} />
        ) : repair && !reduced ? (
          <SafarUndo key={repair.n} stills={STILLS} from={repair.from} to={repair.to} flags={flags} />
        ) : (
          <SafarStages shown={stage} animate={animate} reduced={reduced} />
        )}
        <P.SafarCalmLowcloudScene Move={ValleyMove} />
      </ValleyClock>
    );
  },
  (was, next) => was.stage === next.stage && was.repair?.n === next.repair?.n && was.solved === next.solved && was.won === next.won,
);

export function SafarGame({ stage, animate, facts, moment }: SceneProps) {
  const repair = useRepair(stage, moment);
  return <SafarArt stage={stage} animate={animate} repair={repair} solved={!!facts?.solved} won={!!moment?.solvedFrom} />;
}
