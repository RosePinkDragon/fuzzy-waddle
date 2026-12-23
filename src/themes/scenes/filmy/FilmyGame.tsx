/**
 * The Filmy game scene by danger stage (#188, #189): the backdrop and cliff, with each stage's crocodile,
 * effects and hero from the ported mockups. Each stage loops steadily, a stage change plays between two of
 * them, and the last wrong guess plays the fail beat (design/source/FilmyStageMotion). The sky and the water
 * move under all of it on their own clock (#192, `FilmySky`). The shared stage player draws it.
 */
import { memo, type ComponentType } from 'react';

import type { DangerStage } from '@/game/danger';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { FILMY_CROC_PACE, MOTION } from '@/themes/motion';

import type { SceneProps } from '../../types';
import type { Loop, Offset } from '../hero/motion';
import { drawn, saferThan, useStages, type Drawn, type StagedScene } from '../hero/stages';
import type { MoveProps } from '../move';
import * as P from '../ported';
import { FilmyFail } from './FilmyFail';
import { SkyClock, SkyMove } from './FilmySky';

type Slot = 'sky' | 'crocodile' | 'effects' | 'hero';

const STILLS: Record<Drawn, Partial<Record<Slot, ComponentType<MoveProps>>> & { label: string }> = {
  calm: {
    crocodile: P.FilmyCalmCrocodileScene,
    hero: P.FilmyCalmHeroScene,
    label: P.FilmyCalmSceneLabel,
  },
  uneasy: {
    crocodile: P.FilmyUneasyCrocodileScene,
    effects: P.FilmyUneasyEffectsScene,
    hero: P.FilmyUneasyHeroScene,
    label: P.FilmyUneasySceneLabel,
  },
  danger: {
    crocodile: P.FilmyDangerCrocodileScene,
    effects: P.FilmyDangerEffectsScene,
    hero: P.FilmyDangerHeroScene,
    label: P.FilmyDangerSceneLabel,
  },
  lastLife: {
    sky: P.FilmyLastLifeSkyScene,
    crocodile: P.FilmyLastLifeCrocodileScene,
    effects: P.FilmyLastLifeEffectsScene,
    hero: P.FilmyLastLifeHeroScene,
    label: P.FilmyLastLifeSceneLabel,
  },
};

/** The scarf sways about the point where it is tied on. */
const scarf = (x: number, y: number, rotate = 4): Loop => ({ shape: 'swing', rotate, pivot: [x, y] });

type StageLoops = StagedScene<Slot>['loops'][Drawn];
type Parts = StageLoops['parts'];

const times = (parts: Parts, by: number): Parts =>
  Object.fromEntries(Object.entries(parts).map(([name, loop]) => [name, { ...loop, cycles: (loop.cycles ?? 1) * by }]));

/**
 * One round of a stage's clock, long enough for whole cycles of both: the stage's own parts, and the
 * crocodile's, which go slower (#200). `cycles` are as in one `beatMs`.
 */
const paced = (beatMs: number, stage: Parts, croc: Parts): StageLoops => ({
  periodMs: beatMs * FILMY_CROC_PACE.stage,
  parts: { ...times(stage, FILMY_CROC_PACE.stage), ...times(croc, FILMY_CROC_PACE.croc) },
});

/**
 * The keys are the mockups' `data-move` names, in their art coordinates, except `body`: the whole hero,
 * swaying from his grip in the scene's coordinates. Calm makes several cycles of most parts in one long
 * beat, and stays the calmest.
 */
export const FILMY_LOOPS: StagedScene<Slot>['loops'] = {
  calm: paced(
    MOTION.calmLoopMs,
    {
      body: { shape: 'swing', rotate: 2, pivot: [105, 84], cycles: 3 },
      // His legs trail the sway, and his scarf swings against it.
      legs: { shape: 'swing', rotate: -4, pivot: [118, 118], cycles: 3 },
      scarf: { ...scarf(114, 83, -4), cycles: 3 },
      eyes: { shape: 'blink', opacity: -1, cycles: 3 },
      lids: { shape: 'blink', opacity: -1, cycles: 2 },
      bubbles: { shape: 'ramp', dy: -12, opacity: -1, cycles: 3 },
      shallows: { shape: 'swing', dx: -6, cycles: 2 },
    },
    {
      // The crocodile drifts once a beat, bobbing and dozing.
      croc: { shape: 'swing', dx: 12 },
      bob: { shape: 'swing', dy: 1.2, rotate: 1.5, pivot: [310, 154], cycles: 3 },
    },
  ),
  uneasy: paced(
    MOTION.uneasyLoopMs,
    {
      scarf: scarf(114, 84),
      body: { shape: 'swing', rotate: 3, pivot: [105, 85] },
      // The inner ring (26 wide) grows to the outer one (40) as it fades.
      ripple: { shape: 'ramp', scale: 14 / 26, opacity: -1, pivot: [234, 156] },
    },
    { croc: { shape: 'swing', dx: 5 } },
  ),
  danger: paced(
    MOTION.dangerLoopMs,
    {
      scarf: scarf(117, 89),
      legA: { shape: 'swing', rotate: 8, pivot: [121, 124] },
      legB: { shape: 'swing', rotate: -8, pivot: [121, 124] },
    },
    {
      // Drawn open at 22 degrees: it shuts to 16 and opens again.
      jaw: { shape: 'breathe', rotate: -6 },
      // It lunges at him and draws back.
      croc: { shape: 'breathe', dx: -5 },
    },
  ),
  lastLife: paced(
    MOTION.lastLifeLoopMs,
    {
      scarf: scarf(119, 92),
      arm: { shape: 'swing', rotate: 10, pivot: [128, 92] },
      sparks: { shape: 'breathe', opacity: -0.3 },
    },
    { croc: { shape: 'breathe', dy: -3 } },
  ),
};

/** Where the crocodile's body is in each still, and how far it has reared. */
const CROC: Record<Drawn, { at: readonly [number, number]; tilt: number }> = {
  calm: { at: [310, 154], tilt: 0 },
  uneasy: { at: [262, 153], tilt: 0 },
  danger: { at: [210, 153], tilt: 0 },
  lastLife: { at: [200, 154], tilt: 16 },
};

/** The crocodile of `own` stage, moved to where `other` has it. */
function crocAway(own: Drawn, other: Drawn): Offset {
  const [here, there] = [CROC[own], CROC[other]];
  return { dx: there.at[0] - here.at[0], dy: there.at[1] - here.at[1], rotate: there.tilt - here.tilt, pivot: here.at };
}

/** At danger the grip slides to the fingertips: from a safer stage, the body drops these 5 units. */
const heroAway = (own: Drawn, other: Drawn): Offset | undefined =>
  own === 'danger' && saferThan(other, own) ? { dy: -5 } : undefined;

/** What the scene is called to screen readers at each stage. */
export const filmyGameLabel = (stage: DangerStage): string => STILLS[drawn(stage)].label;

const FILMY: StagedScene<Slot> = {
  id: 'filmy',
  stills: STILLS,
  loops: FILMY_LOOPS,
  heroTravel: heroAway,
  partTravel: { croc: crocAway },
  Move: SkyMove,
};

function FilmyStages({ shown, animate, reduced }: { shown: Drawn; animate: boolean; reduced: boolean }) {
  const slot = useStages(FILMY, shown, animate, reduced);
  return (
    <>
      {slot('sky')}
      <P.FilmyBackdropScene Move={SkyMove} />
      {slot('crocodile')}
      <P.FilmyCalmCliffScene />
      {slot('effects')}
      {slot('hero')}
    </>
  );
}

function FilmyScene({ stage, animate }: SceneProps) {
  const reduced = useReduceMotion();
  // A run that was already lost is a still picture, sky and all.
  const running = !reduced && (stage !== 'out' || animate);
  return (
    <SkyClock running={running}>
      {stage === 'out' ? (
        <FilmyFail animate={animate} reduced={reduced} />
      ) : (
        <FilmyStages shown={stage} animate={animate} reduced={reduced} />
      )}
    </SkyClock>
  );
}

/** Only the stage and `animate` change the picture, so a guess that keeps them doesn't re-render it. */
export const FilmyGame = memo(FilmyScene, (a, b) => a.stage === b.stage && a.animate === b.animate);
