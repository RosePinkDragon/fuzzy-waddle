/**
 * The Filmy game scene by danger stage (#188, #189): the still backdrop and cliff, with each stage's sky,
 * crocodile, effects and hero from the ported mockups. Each stage loops steadily, a stage change plays
 * between two of them, and the last wrong guess plays the fail beat (design/source/FilmyStageMotion).
 */
import { createContext, memo, useContext, useEffect, type ComponentType, type ReactNode } from 'react';
import { useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { timing } from '@/components/motion';
import type { DangerStage } from '@/game/danger';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { MOTION } from '@/themes/motion';

import type { SceneProps } from '../../types';
import { Moving, useStageChange, useStageLoop, type Loop, type Offset } from '../hero/motion';
import type { MoveProps } from '../move';
import * as P from '../ported';
import { FilmyFail } from './FilmyFail';

type Slot = 'sky' | 'crocodile' | 'effects' | 'hero';
/** The stages that loop. `out` is the fail beat. */
type Drawn = Exclude<DangerStage, 'out'>;

const STILLS: Record<Drawn, Partial<Record<Slot, ComponentType<MoveProps>>> & { label: string }> = {
  calm: {
    sky: P.FilmyCalmSkyScene,
    crocodile: P.FilmyCalmCrocodileScene,
    hero: P.FilmyCalmHeroScene,
    label: P.FilmyCalmSceneLabel,
  },
  uneasy: {
    // The same sky until the last life: one component, so a change doesn't fade the moon over itself.
    sky: P.FilmyCalmSkyScene,
    crocodile: P.FilmyUneasyCrocodileScene,
    effects: P.FilmyUneasyEffectsScene,
    hero: P.FilmyUneasyHeroScene,
    label: P.FilmyUneasySceneLabel,
  },
  danger: {
    sky: P.FilmyCalmSkyScene,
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
const scarf = (x: number, y: number): Loop => ({ shape: 'swing', rotate: 4, pivot: [x, y] });

/**
 * Each stage's steady loop: its period, and what moves by how much. The keys are the mockups' `data-move`
 * names, in their art coordinates, except `body`: the whole hero, swaying from his grip.
 */
export const FILMY_LOOPS: Record<Drawn, { periodMs: number; parts: Readonly<Record<string, Loop>> }> = {
  calm: {
    periodMs: MOTION.calmLoopMs,
    parts: { scarf: scarf(186, 83), bubbles: { shape: 'ramp', dy: -6, opacity: -1 } },
  },
  uneasy: {
    periodMs: MOTION.uneasyLoopMs,
    parts: {
      scarf: scarf(186, 84),
      body: { shape: 'swing', rotate: 3, pivot: [177, 85] },
      // The inner ring (26 wide) grows to the outer one (40) as it fades.
      ripple: { shape: 'ramp', scale: 14 / 26, opacity: -1, pivot: [272, 156] },
    },
  },
  danger: {
    periodMs: MOTION.dangerLoopMs,
    parts: {
      scarf: scarf(189, 89),
      legA: { shape: 'swing', rotate: 8, pivot: [193, 124] },
      legB: { shape: 'swing', rotate: -8, pivot: [193, 124] },
      // Drawn open at 22 degrees: it shuts to 16 and opens again.
      jaw: { shape: 'breathe', rotate: -6 },
    },
  },
  lastLife: {
    periodMs: MOTION.lastLifeLoopMs,
    parts: {
      scarf: scarf(191, 92),
      arm: { shape: 'swing', rotate: 10, pivot: [200, 92] },
      sparks: { shape: 'breathe', opacity: -0.3 },
      croc: { shape: 'breathe', dy: -3 },
    },
  },
};

const ORDER: readonly Drawn[] = ['calm', 'uneasy', 'danger', 'lastLife'];

/** Where the crocodile's body is in each still, and how far it has reared. */
const CROC: Record<Drawn, { at: readonly [number, number]; tilt: number }> = {
  calm: { at: [310, 154], tilt: 0 },
  uneasy: { at: [300, 153], tilt: 0 },
  danger: { at: [276, 153], tilt: 0 },
  lastLife: { at: [272, 154], tilt: 16 },
};

/** The crocodile of `own` stage, moved to where `other` has it. */
function crocAway(own: Drawn, other: Drawn): Offset {
  const [here, there] = [CROC[own], CROC[other]];
  return { dx: there.at[0] - here.at[0], dy: there.at[1] - here.at[1], rotate: there.tilt - here.tilt, pivot: here.at };
}

/** At danger the grip slides to the fingertips: from a safer stage, the body drops these 5 units. */
const heroAway = (own: Drawn, other: Drawn): Offset | undefined =>
  own === 'danger' && ORDER.indexOf(other) < ORDER.indexOf(own) ? { dy: -5 } : undefined;

function changeMs(from: Drawn, to: Drawn, reduced: boolean): number {
  if (reduced) return MOTION.reducedFadeMs;
  if (ORDER.indexOf(to) < ORDER.indexOf(from)) return MOTION.reliefMs;
  return to === 'lastLife' ? MOTION.lastLifeChangeMs : MOTION.stageChangeMs;
}

const drawn = (stage: DangerStage): Drawn => (stage === 'out' ? 'lastLife' : stage);

/** What the scene is called to screen readers at each stage. */
export const filmyGameLabel = (stage: DangerStage): string => STILLS[drawn(stage)].label;

/** What a moving part inside a layer needs to know about it. */
const LayerContext = createContext<{
  stage: Drawn;
  clock: SharedValue<number>;
  presence: SharedValue<number>;
  croc?: Offset;
} | null>(null);

/** Moves one named part of the ported art, if it moves at this stage. */
function FilmyMove({ name, children }: { name: string; children: ReactNode }) {
  const { stage, clock, presence, croc } = useContext(LayerContext)!;
  const loop = FILMY_LOOPS[stage].parts[name];
  // The crocodile also travels between stages, so it is always wrapped: a change never remounts it.
  if (!loop && name !== 'croc') return <>{children}</>;
  return (
    <Moving loop={loop} clock={clock} away={name === 'croc' ? croc : undefined} presence={presence}>
      {children}
    </Moving>
  );
}

interface LayerProps {
  stage: Drawn;
  slot: Slot;
  visible: boolean;
  /** The other stage of a change that is playing: the layer fades. Null: it is set at once. */
  other: Drawn | null;
  ms: number;
  clock: SharedValue<number>;
  reduced: boolean;
  children: ReactNode;
}

/** One stage's part. It only ever animates opacity and transform. */
function Layer({ stage, slot, visible, other, ms, clock, reduced, children }: LayerProps) {
  const fading = other !== null;
  const presence = useSharedValue(visible && fading ? 0 : 1);
  useEffect(() => {
    const to = visible ? 1 : 0;
    presence.set(fading ? withTiming(to, timing(ms)) : to);
  }, [visible, fading, ms, presence]);
  // Under reduce motion a change is a plain fade: nothing travels.
  const travels = other !== null && !reduced;

  return (
    <Moving
      loop={slot === 'hero' ? FILMY_LOOPS[stage].parts.body : undefined}
      clock={clock}
      away={travels && slot === 'hero' ? heroAway(stage, other) : undefined}
      presence={presence}
      fade
      testID={`filmy-${slot}-${stage}`}
    >
      <LayerContext.Provider value={{ stage, clock, presence, croc: travels ? crocAway(stage, other) : undefined }}>
        {children}
      </LayerContext.Provider>
    </Moving>
  );
}

function FilmyStages({ shown, animate, reduced }: { shown: Drawn; animate: boolean; reduced: boolean }) {
  const { from, ms } = useStageChange(shown, animate, (a, b) => changeMs(a, b, reduced));
  const clock = useStageLoop(shown, FILMY_LOOPS[shown].periodMs, !reduced, ms);

  // Keyed by stage, so the incoming layer stays mounted when it later becomes the outgoing one.
  const slot = (name: Slot) => {
    const changes = from !== null && STILLS[from][name] !== STILLS[shown][name];
    return (changes ? [from, shown] : [shown]).map((s) => {
      const Part = STILLS[s][name];
      return Part ? (
        <Layer
          key={s}
          stage={s}
          slot={name}
          visible={s === shown}
          other={!changes ? null : s === shown ? from : shown}
          ms={ms}
          clock={clock}
          reduced={reduced}
        >
          <Part Move={FilmyMove} />
        </Layer>
      ) : null;
    });
  };

  return (
    <>
      {slot('sky')}
      <P.FilmyBackdropScene />
      {slot('crocodile')}
      <P.FilmyCalmCliffScene />
      {slot('effects')}
      {slot('hero')}
    </>
  );
}

function FilmyScene({ stage, animate }: SceneProps) {
  const reduced = useReduceMotion();
  return stage === 'out' ? (
    <FilmyFail animate={animate} reduced={reduced} />
  ) : (
    <FilmyStages shown={stage} animate={animate} reduced={reduced} />
  );
}

/** Only the stage and `animate` change the picture, so a guess that keeps them doesn't re-render it. */
export const FilmyGame = memo(FilmyScene, (a, b) => a.stage === b.stage && a.animate === b.animate);
