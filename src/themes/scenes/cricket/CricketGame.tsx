/**
 * The Cricket game scene by danger stage (#127, #203): the ground, the scoreboard, and each stage's bowler,
 * batsman and ball from the ported mockups. Each stage loops steadily and a stage change plays between two of
 * them (design/source/CricketStageMotion). The shared stage player draws it. The stadium behind is
 * `CricketStadium`, and at `out` the bowled beat plays (`CricketFail`, #204).
 */
import { createContext, memo, useContext, useEffect, useState, type ComponentType } from 'react';

import { chase } from '@/copy/strings';
import { chaseScore, type SceneFacts } from '@/game/chase';
import type { DangerStage } from '@/game/danger';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { MOTION } from '@/themes/motion';

import type { SceneProps } from '../../types';
import type { Loop, Offset } from '../hero/motion';
import { useStages, type Drawn, type StagedScene, type Travel } from '../hero/stages';
import { Still, type MoveProps } from '../move';
import * as P from '../ported';
import { Board } from './Board';
import { CricketFail, STRUCK_MS } from './CricketFail';
import { GroundClock, GroundMove } from './CricketGround';

type Slot = 'sky' | 'bowler' | 'stumps' | 'hero' | 'ball';
type Point = readonly [number, number];

/** The stumps are the same in every stage; only the last life rattles their bails. */
const stumps = P.CricketCalmStumpsScene;

const STILLS: Record<Drawn, Partial<Record<Slot, ComponentType<MoveProps>>> & { label: string }> = {
  calm: {
    bowler: P.CricketCalmBowlerScene,
    stumps,
    hero: P.CricketCalmHeroScene,
    ball: P.CricketCalmBallScene,
    label: P.CricketCalmSceneLabel,
  },
  uneasy: {
    bowler: P.CricketUneasyBowlerScene,
    stumps,
    hero: P.CricketUneasyHeroScene,
    label: P.CricketUneasySceneLabel,
  },
  danger: {
    bowler: P.CricketDangerBowlerScene,
    stumps,
    hero: P.CricketDangerHeroScene,
    ball: P.CricketDangerBallScene,
    label: P.CricketDangerSceneLabel,
  },
  lastLife: {
    sky: P.CricketLastLifeSkyScene,
    bowler: P.CricketLastLifeBowlerScene,
    stumps,
    hero: P.CricketLastLifeHeroScene,
    ball: P.CricketLastLifeBallScene,
    label: P.CricketLastLifeSceneLabel,
  },
};

const sway = (rotate: number, x: number, y: number, cycles = 1): Loop => ({ shape: 'swing', rotate, pivot: [x, y], cycles });
const spin = (x: number, y: number): Loop => ({ shape: 'ramp', rotate: 360, pivot: [x, y] });

/**
 * The keys are the mockups' `data-move` names. Pivots are in the art's coordinates; those of the bowler's arm
 * and legs are in his own, measured from his feet.
 */
export const CRICKET_LOOPS: StagedScene<Slot>['loops'] = {
  // Three of each in a round: he breathes, taps his bat and blinks, and the bowler tosses the ball.
  calm: {
    periodMs: MOTION.cricketCalmLoopMs,
    parts: {
      upper: { shape: 'breathe', dy: 1.6, cycles: 3 },
      bat: { shape: 'breathe', rotate: -9, pivot: [112, 112], cycles: 3 },
      scarf: sway(6, 116, 110, 3),
      eyes: { shape: 'blink', opacity: -1, cycles: 3 },
      toss: { shape: 'breathe', dy: -20, cycles: 3 },
      bArm: { shape: 'breathe', rotate: 12, pivot: [0, -73], cycles: 3 },
    },
  },
  // He crouches lower and the bowler runs in, in slow motion.
  uneasy: {
    periodMs: MOTION.cricketUneasyLoopMs,
    parts: {
      upper: { shape: 'breathe', dy: 2.2 },
      bat: sway(4, 118, 120),
      scarf: sway(4, 122, 118),
      bowler: { shape: 'swing', dx: 5 },
      bLegA: sway(16, 0, -39, 2),
      bLegB: sway(-16, 0, -39, 2),
    },
  },
  // The burning ball hangs in the air.
  danger: {
    periodMs: MOTION.cricketDangerLoopMs,
    parts: {
      ball: { shape: 'swing', dy: 1.5 },
      spin: spin(204, 158),
      trail: { shape: 'breathe', stretch: 0.14, pivot: [204, 158], cycles: 2 },
      bat: sway(7, 120, 116),
    },
  },
  lastLife: {
    periodMs: MOTION.cricketLastLifeLoopMs,
    parts: {
      ball: { shape: 'swing', dy: 1 },
      spin: spin(94, 177),
      bails: sway(2.5, 54, 141, 2),
      armL: sway(10, 134, 114),
      bat: sway(-8, 134, 114),
      bowler: { shape: 'breathe', dy: -3, cycles: 2 },
    },
  },
};

/** Where the bowler's feet are in each still, and how big he is: he comes closer as wickets fall. */
const BOWLER: Record<Drawn, { at: Point; size: number }> = {
  calm: { at: [330, 171], size: 0.62 },
  uneasy: { at: [309, 186], size: 0.84 },
  danger: { at: [322, 187], size: 0.92 },
  lastLife: { at: [312, 186], size: 0.94 },
};

/** Where the ball is in each still, and its radius. At uneasy it is in the bowler's raised hand. */
const BALL: Record<Drawn, { at: Point; size: number }> = {
  calm: { at: [320.7, 138], size: 3.6 },
  uneasy: { at: [314.9, 97], size: 4.2 },
  danger: { at: [204, 158], size: 7 },
  lastLife: { at: [94, 177], size: 7 },
};

/** Where the batsman's head is in each still: his body moves with it, into a crouch and back. */
const HEAD: Record<Drawn, Point> = { calm: [112, 99], uneasy: [118, 107], danger: [120, 103], lastLife: [134, 101] };

function shift(here: Point, there: Point): Offset {
  return { dx: there[0] - here[0], dy: there[1] - here[1] };
}

/** Something drawn at its own place and size in each still, moved and sized to where `other` has it. */
const between =
  (places: Record<Drawn, { at: Point; size: number }>): Travel =>
  (own, other) => ({
    ...shift(places[own].at, places[other].at),
    scale: places[other].size / places[own].size - 1,
    pivot: places[own].at,
  });

const ballTravel = between(BALL);

const CRICKET: StagedScene<Slot> = {
  id: 'cricket',
  stills: STILLS,
  loops: CRICKET_LOOPS,
  partTravel: {
    bowler: between(BOWLER),
    // The calm ball and the flying one are the same ball.
    toss: ballTravel,
    ball: ballTravel,
    upper: (own, other) => shift(HEAD[own], HEAD[other]),
  },
  Move: Still,
};

/** What the scene is called to screen readers: the picture at this stage, then the score if it shows one. */
export function cricketGameLabel(stage: DangerStage, facts?: SceneFacts): string {
  const picture = stage === 'out' ? chase.bowledPicture : STILLS[stage].label;
  if (!facts) return picture;
  const score = chaseScore(facts);
  const say = { chasing: chase.boardA11y, won: chase.wonA11y, allOut: chase.allOutA11y }[score.result];
  return `${picture} ${say(score)}`;
}

/** What a screen reader is told once, as the result comes in; null while the chase is on. */
export function cricketStatus(facts: SceneFacts): string | null {
  const score = chaseScore(facts);
  return score.result === 'allOut' ? chase.allOutA11y(score) : null;
}

/** The flop screen's picture, by name and score. */
export function cricketLoseLabel(facts?: SceneFacts): string {
  return cricketGameLabel('out', facts);
}

const BoardContext = createContext<Pick<SceneProps, 'facts' | 'animate'>>({ animate: false });

/** The board reads the counts itself, so a guess that only changes them leaves the art alone. */
function LiveBoard({ reduced, holdChase, justFell }: { reduced: boolean; holdChase?: boolean; justFell?: boolean }) {
  const { facts, animate } = useContext(BoardContext);
  return facts ? <Board facts={facts} animate={animate} reduced={reduced} holdChase={holdChase} justFell={justFell} /> : null;
}

/**
 * The board through the bowled beat: the last wicket pops, and ALL OUT comes up as the ball hits (under reduce
 * motion, as the fade starts). It holds its own state, so the beat's art is not rendered again for it.
 */
function BowledBoard({ animate, reduced }: { animate: boolean; reduced: boolean }) {
  const [struck, setStruck] = useState(!animate);
  useEffect(() => {
    if (!animate) return;
    const wait = setTimeout(() => setStruck(true), reduced ? MOTION.failHoldReducedMs : STRUCK_MS);
    return () => clearTimeout(wait);
  }, [animate, reduced]);
  return <LiveBoard reduced={reduced} holdChase={!struck} justFell={animate} />;
}

function CricketStages({ shown, animate, reduced }: { shown: Drawn; animate: boolean; reduced: boolean }) {
  const slot = useStages(CRICKET, shown, animate, reduced);
  return (
    <>
      {slot('sky')}
      <LiveBoard reduced={reduced} />
      {slot('bowler')}
      {slot('stumps')}
      {slot('hero')}
      {slot('ball')}
    </>
  );
}

/** Only the stage and `animate` change the art, so a guess that keeps them doesn't re-render it. */
const CricketArt = memo(function CricketArt({ stage, animate }: Pick<SceneProps, 'stage' | 'animate'>) {
  const reduced = useReduceMotion();
  // A run that was already lost is a still picture, ground and all.
  const running = !reduced && (stage !== 'out' || animate);
  return (
    <GroundClock running={running}>
      <P.CricketCalmGroundScene Move={GroundMove} />
      {stage === 'out' ? (
        <CricketFail animate={animate} reduced={reduced}>
          <BowledBoard animate={animate} reduced={reduced} />
        </CricketFail>
      ) : (
        <CricketStages shown={stage} animate={animate} reduced={reduced} />
      )}
    </GroundClock>
  );
});

export function CricketGame({ stage, animate, facts }: SceneProps) {
  return (
    <BoardContext.Provider value={{ facts, animate }}>
      <CricketArt stage={stage} animate={animate} />
    </BoardContext.Provider>
  );
}
