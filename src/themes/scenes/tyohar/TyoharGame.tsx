/**
 * The Tyohar game scene by danger stage (#126, #223): the hero tied to the sutli bomb in the mohalla, with each
 * stage's monkey and hero from the ported mockups. Each stage loops steadily and a stage change plays between
 * two of them (design/source/TyoharStageMotion). The shared stage player draws it, over the mohalla's own clock
 * (`Mohalla`). The diyas, fuse and spark follow every life, not only the stage. At `out` the blast plays in the
 * stages' place (`TyoharFail`), an Undo relights a diya (`TyoharUndo`, #226), and a solved word frees him
 * (`TyoharWin`, #227).
 */
import { createContext, memo, useContext, useEffect, useState, type ComponentType } from 'react';

import { rescue } from '@/copy/strings';
import type { SceneFacts } from '@/game/chase';
import type { DangerStage } from '@/game/danger';
import type { LifeMark } from '@/game/difficulty';
import { useUndoBeat, type SceneMoment } from '@/hooks/useSceneMoment';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { MOTION } from '@/themes/motion';

import type { SceneProps } from '../../types';
import { DiyaRow } from '../DiyaRow';
import { useStageChange, type Loop, type Offset } from '../hero/motion';
import { drawn, useStages, type Drawn, type Run, type StagedScene } from '../hero/stages';
import type { Stop } from '../hero/tracks';
import { Still, type MoveProps } from '../move';
import * as P from '../ported';
import { Fuse, FuseContext, Spark, sparkPlace, UNLIT } from './Fuse';
import { mohalla } from './Mohalla';
import { TyoharFail } from './TyoharFail';
import { Flare, TyoharUndo } from './TyoharUndo';
import { TyoharWin } from './TyoharWin';

type Slot = 'tint' | 'monkey' | 'bomb' | 'hero' | 'effects' | 'spark';
type Point = readonly [number, number];

/** The bomb is the same in every stage; only its loop differs. */
const bomb = P.TyoharCalmBombScene;

const STILLS: Record<Drawn, Partial<Record<Slot, ComponentType<MoveProps>>> & { label: string }> = {
  calm: { monkey: P.TyoharCalmMonkeyScene, bomb, hero: P.TyoharCalmHeroScene, label: P.TyoharCalmSceneLabel },
  uneasy: {
    monkey: P.TyoharUneasyMonkeyScene,
    bomb,
    hero: P.TyoharUneasyHeroScene,
    spark: Spark,
    label: P.TyoharUneasySceneLabel,
  },
  danger: {
    monkey: P.TyoharDangerMonkeyScene,
    bomb,
    hero: P.TyoharDangerHeroScene,
    effects: P.TyoharDangerEffectsScene,
    spark: Spark,
    label: P.TyoharDangerSceneLabel,
  },
  lastLife: {
    tint: P.TyoharLastLifeTintScene,
    monkey: P.TyoharLastLifeMonkeyScene,
    bomb,
    hero: P.TyoharLastLifeHeroScene,
    effects: P.TyoharLastLifeEffectsScene,
    spark: Spark,
    label: P.TyoharLastLifeSceneLabel,
  },
};

const swing = (rotate: number, pivot: Point, cycles = 1, offset = 0): Loop => ({ shape: 'swing', rotate, pivot, cycles, offset });
const blink = (cycles: number): Loop => ({ shape: 'blink', opacity: -1, cycles });
const bob = (dy: number, cycles: number): Loop => ({ shape: 'breathe', dy, cycles });
/** Runs out, fading, and starts again. */
const fly = (dx: number, dy: number, offset = 0): Loop => ({ shape: 'ramp', dx, dy, opacity: -1, cycles: 2, offset });
/** Sweat, falling. */
const drip = (dy: number): Loop => ({ shape: 'ramp', dy, opacity: -1, cycles: 2 });

// Where his legs turn, and where he and the bomb rock.
const HIPS: Point = [233, 127];
const SEAT: Point = [232, 179];
const flicker = (rotate: number, offset = 0): Loop => ({ shape: 'breathe', opacity: -0.5, rotate, pivot: [112, 178.5], cycles: 2, offset });

/** The spark is one art moved along the fuse, so it loops the same in every lit stage. */
const SPARK: Readonly<Record<string, Loop>> = {
  glow: { shape: 'breathe', opacity: -0.5, cycles: 2 },
  sparkA: flicker(12),
  sparkB: flicker(-14, 0.5),
  ember1: fly(-3, -9),
  ember2: fly(4, -8, 0.5),
};

/** The keys are the mockups' `data-move` names. Pivots are in the art's coordinates. */
export const TYOHAR_LOOPS: StagedScene<Slot>['loops'] = {
  // He swings his legs, looks about and blinks, and the monkey bobs and tosses the twine roll.
  calm: {
    periodMs: MOTION.tyoharCalmLoopMs,
    parts: {
      upper: swing(1.6, HIPS, 3),
      head: { ...swing(5, [232, 100], 3, 0.2), dx: 1 },
      legL: swing(8, HIPS, 4),
      legR: swing(-8, HIPS, 4, 0.15),
      eyes: blink(3),
      scarf: swing(6, [228, 103], 3),
      monkey: bob(-1.6, 4),
      mHead: swing(4, [287, 158], 3),
      mArm: swing(8, [283, 162], 4),
      mTail: swing(8, [295, 172], 4),
      mEyes: blink(2),
    },
  },
  // He leans in the twine to look, the monkey giggles and the spark spits embers.
  uneasy: {
    periodMs: MOTION.tyoharUneasyLoopMs,
    parts: {
      upper: swing(2.5, HIPS),
      head: { shape: 'breathe', dx: -2, rotate: -5, pivot: [228, 101] },
      legL: swing(6, HIPS),
      scarf: swing(8, [233, 103], 2),
      drops: drip(9),
      mArm: swing(6, [47, 162], 2),
      mHead: swing(4, [43, 158], 2),
      monkey: bob(-2, 2),
      mTail: swing(9, [35, 172], 2),
      ...SPARK,
    },
  },
  // He wriggles and kicks, the bomb rocks and the monkey sways.
  danger: {
    periodMs: MOTION.tyoharDangerLoopMs,
    parts: {
      hero: swing(2.5, SEAT, 2),
      bomb: swing(2.5, SEAT, 2),
      upper: swing(6, [234, 127], 2, 0.25),
      head: swing(5, [245, 102], 2, 0.5),
      legL: swing(12, HIPS, 2),
      legR: swing(-12, HIPS, 2, 0.2),
      scarf: swing(8, [240, 104], 2),
      drops: drip(9),
      wriggle: { shape: 'breathe', opacity: -1, cycles: 2 },
      monkey: swing(2.5, [34, 180]),
      mTail: swing(8, [27, 172], 2),
      ...SPARK,
    },
  },
  // He puffs at the spark and kicks, the bomb rocks and the kadhai lifts.
  lastLife: {
    periodMs: MOTION.tyoharLastLifeLoopMs,
    parts: {
      hero: swing(2, SEAT, 2),
      bomb: swing(2, SEAT, 2),
      head: { shape: 'breathe', dx: -2.5, rotate: -6, pivot: [227, 102], cycles: 2 },
      legL: swing(10, HIPS, 2),
      legR: swing(-10, HIPS, 2, 0.2),
      scarf: swing(9, [233, 103], 2),
      drops: drip(8),
      blow: fly(-5, 5),
      smoke: { shape: 'breathe', dy: -4, opacity: -0.5 },
      shake: { shape: 'breathe', opacity: -0.8, cycles: 2 },
      monkey: { shape: 'swing', dx: 0.8, cycles: 2 },
      pot: bob(-2.4, 1),
      mTail: swing(6, [22, 177]),
      ...SPARK,
    },
  },
};

/** Where the monkey sits in each still: he runs from the bomb to the fuse to light it, then backs off. */
const MONKEY: Record<Drawn, Point> = { calm: [288, 165], uneasy: [42, 165], danger: [34, 165], lastLife: [30, 167] };

const run = (own: Drawn, other: Drawn): Offset => ({ dx: MONKEY[other][0] - MONKEY[own][0], dy: MONKEY[other][1] - MONKEY[own][1] });

/** Five small hops on the way, each up and back (#236). */
const HOPS: Stop[] = Array.from({ length: 5 }, (_, i): Stop[] => {
  const at = (i * MOTION.tyoharRunMs) / 5;
  const half = MOTION.tyoharRunMs / 10;
  return [
    [at + half, -6, 'out'],
    [at + 2 * half, 0, 'in'],
  ];
}).flat();

/**
 * The monkey's run from the bomb to the fuse (design/source/SlowerScenes.md): solid, at a steady pace after he
 * sets off. The spark and the uneasy monkey come only as he gets there.
 */
export const MONKEY_RUN: Run<Slot> = {
  part: 'monkey',
  track: {
    channels: {
      x: [[0, 0], [200, -21, 'in'], [1100, -214], [MOTION.tyoharRunMs, MONKEY.uneasy[0] - MONKEY.calm[0], 'out']],
      y: [[0, 0], ...HOPS],
    },
  },
  ms: MOTION.tyoharRunMs,
  slots: ['monkey', 'spark'],
  arriveMs: MOTION.tyoharRunArriveMs,
};

const TYOHAR: StagedScene<Slot> = {
  id: 'tyohar',
  stills: STILLS,
  loops: TYOHAR_LOOPS,
  partTravel: { monkey: run },
  Move: Still,
  unhurried: true,
  runs: (from, to) => (from === 'calm' && to === 'uneasy' ? MONKEY_RUN : undefined),
};

/** What the scene is called to screen readers. */
export function tyoharGameLabel(stage: DangerStage, facts?: SceneFacts): string {
  if (facts?.solved) return rescue.freePicture;
  return stage === 'out' ? P.TyoharFlopSceneLabel : STILLS[drawn(stage)].label;
}

interface DiyaState {
  marks: LifeMark[];
  animate: boolean;
  reduced: boolean;
  /** The Undo playing now, and the diyas it relights. */
  flare?: { n: number; spots: number[] };
}

const DiyaContext = createContext<DiyaState>({ marks: [], animate: false, reduced: false });

/** The diyas read the lives themselves, so a lost life that keeps the stage leaves the art alone. */
function Diyas() {
  const { flare, ...row } = useContext(DiyaContext);
  return (
    <>
      <DiyaRow {...row} />
      {flare && <Flare key={flare.n} spots={flare.spots} count={row.marks.length} />}
    </>
  );
}

/** An Undo that steps the stage back, which is the one that changes the art. */
interface StepBack {
  n: number;
  from: Drawn;
}

/** How many Undos the word has had: each ends a run at once. */
const UndoContext = createContext(0);

function TyoharStages({ shown, animate, reduced }: { shown: Drawn; animate: boolean; reduced: boolean }) {
  const slot = useStages(TYOHAR, shown, animate, reduced, useContext(UndoContext));
  return (
    <>
      {slot('tint')}
      <Fuse />
      {slot('monkey')}
      {slot('bomb')}
      {slot('hero')}
      {slot('effects')}
      {slot('spark')}
    </>
  );
}

/** The blast, or its last frame. Its diyas are the lives as the run leaves them. */
function Fallen({ animate, reduced }: { animate: boolean; reduced: boolean }) {
  return <TyoharFail marks={useContext(DiyaContext).marks} animate={animate} reduced={reduced} />;
}

interface ArtProps extends Pick<SceneProps, 'stage' | 'animate'> {
  back: StepBack | null;
  solved: boolean;
  /** It was solved while on screen, so the win plays. */
  won: boolean;
}

/**
 * Only the stage, an Undo that steps it back and a solve change the picture, and `animate` matters only as the
 * stage does, so a guess that keeps the stage doesn't re-render the art.
 */
const TyoharArt = memo(
  function TyoharArt({ stage, animate, back, solved, won }: ArtProps) {
    const reduced = useReduceMotion();
    return (
      <mohalla.Clock running={!reduced}>
        <P.TyoharCalmSkyScene Move={mohalla.Move} />
        {stage === 'out' ? (
          <Fallen animate={animate} reduced={reduced} />
        ) : (
          <>
            <P.TyoharCalmLampsScene Move={mohalla.Move} />
            <P.TyoharCalmStreetScene Move={mohalla.Move} />
            <P.TyoharCalmStringScene Move={mohalla.Move} />
            <Diyas />
            {solved ? (
              <TyoharWin stills={STILLS} from={drawn(stage)} animate={won} reduced={reduced} />
            ) : back ? (
              <TyoharUndo key={back.n} stills={STILLS} from={back.from} to={drawn(stage)} />
            ) : (
              <TyoharStages shown={stage} animate={animate} reduced={reduced} />
            )}
          </>
        )}
      </mohalla.Clock>
    );
  },
  (was, next) => was.stage === next.stage && was.back?.n === next.back?.n && was.solved === next.solved && was.won === next.won,
);

const livesIn = (marks: LifeMark[]) => marks.filter((m) => m === 'live').length;

/**
 * The Undo playing now, or null: it lasts `reliefMs`, and ends at once on the next guess. It has the picture it
 * started from, and which of the diyas and the fuse haven't switched yet. Under reduce motion none plays.
 */
function useUndo(stage: DangerStage, marks: LifeMark[], moment: SceneMoment | undefined, reduced: boolean) {
  const undos = moment?.undos ?? 0;
  const n = useUndoBeat(undos, MOTION.reliefMs);
  const unlit = useUndoBeat(undos, MOTION.undoDiyaMs) > 0;
  const unburnt = useUndoBeat(undos, MOTION.undoFuseMs) > 0;
  const now = { stage, marks };
  const [seen, setSeen] = useState({ undos, now, from: now });
  if (seen.undos !== undos || seen.now.stage !== stage || seen.now.marks.join() !== marks.join()) {
    setSeen({ undos, now, from: undos > seen.undos ? seen.now : seen.from });
  }
  return n && moment?.undone && !reduced ? { n, from: seen.from, unlit, unburnt } : null;
}

/**
 * Whether the monkey is on his way to light the fuse. It stays whole and the spark hidden until he is there,
 * whatever the lives do meanwhile. `broke` is true as the next stage cuts him off: the spark, never yet seen,
 * is then lit where it belongs with no run. An Undo, a solve or the last wrong guess ends it too.
 */
function useLighting(stage: DangerStage, animate: boolean, undos: number) {
  const [seen, setSeen] = useState({ stage, undos, on: false });
  let next = seen;
  if (seen.stage !== stage || seen.undos !== undos) {
    next = { stage, undos, on: animate && seen.undos === undos && seen.stage === 'calm' && stage === 'uneasy' };
  } else if (seen.on && !animate) {
    next = { ...seen, on: false };
  }
  if (next !== seen) setSeen(next);
  useEffect(() => {
    if (!seen.on) return;
    const there = setTimeout(() => setSeen((s) => ({ ...s, on: false })), MOTION.tyoharRunMs);
    return () => clearTimeout(there);
  }, [seen.on]);
  return { lighting: next.on, broke: seen.on && !next.on && seen.undos === undos };
}

export function TyoharGame({ marks, stage, animate, facts, moment }: SceneProps) {
  const reduced = useReduceMotion();
  // Lives won back by solving the word (a boss refill) are no Undo: nothing plays.
  const live = animate && !facts?.solved;
  const undo = useUndo(stage, marks, moment, reduced);
  const place = sparkPlace(stage, livesIn(marks));
  const ms = (was: number, now: number) => {
    if (reduced) return MOTION.reducedFadeMs;
    // Only an Undo takes the spark back.
    return now > was ? MOTION.undoSparkMs : MOTION.unhurriedStageChangeMs;
  };
  const undos = moment?.undos ?? 0;
  const { lighting, broke } = useLighting(stage, live && !reduced, undos);
  const change = useStageChange(place, live && !lighting && !broke, ms);
  // Once the fuse is out again, the spark fades where it was.
  const [lit, setLit] = useState(place === UNLIT ? 5 : place);
  if (place !== UNLIT && place !== lit) setLit(place);
  // While it runs on, the fuse ahead of it is not yet burnt. Running back, it is whole behind it at once, or on
  // an Undo a moment later.
  const burnt = undo?.unburnt ? sparkPlace(undo.from.stage, livesIn(undo.from.marks)) : Math.max(place, change.from ?? place);
  const burntTo = lighting ? UNLIT : burnt;
  const from = place === UNLIT || change.from === UNLIT ? null : change.from;
  const relit = undo ? marks.flatMap((m, i) => (m === 'live' && undo.from.marks[i] !== 'live' ? [i] : [])) : [];
  const diyas: DiyaState = {
    marks: undo?.unlit ? undo.from.marks : marks,
    // An Undo's diya comes on at once, under its flare.
    animate: live && !undo,
    reduced,
    flare: undo ? { n: undo.n, spots: relit } : undefined,
  };
  const back = undo && drawn(undo.from.stage) !== drawn(stage) ? { n: undo.n, from: drawn(undo.from.stage) } : null;
  return (
    <DiyaContext.Provider value={diyas}>
      <FuseContext.Provider value={{ burntTo, lit, from, ms: change.ms, reduced }}>
        <UndoContext.Provider value={undos}>
          <TyoharArt stage={stage} animate={live} back={back} solved={!!facts?.solved} won={!!moment?.solvedFrom} />
        </UndoContext.Provider>
      </FuseContext.Provider>
    </DiyaContext.Provider>
  );
}
