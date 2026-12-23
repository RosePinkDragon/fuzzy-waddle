/**
 * The stage player of a living scene (#189, shared by themes since #202): each stage's still in named slots,
 * each on a layer that crossfades into the next stage's, with a loop clock per stage and parts that travel
 * across a change. A theme gives it the art and the numbers. It only ever animates opacity and transform.
 * Where a theme is unhurried (#236), a step to a worse stage swaps its art fast and then travels in full view,
 * and one change may be a run: a part that goes its own way before the art swaps.
 */
import { createContext, useContext, useEffect, type ComponentType, type ReactNode } from 'react';
import {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { timing } from '@/components/motion';
import type { DangerStage } from '@/game/danger';
import { MOTION } from '@/themes/motion';

import type { MoveProps, SceneMove } from '../move';
import {
  AnimatedG,
  groupProps,
  matrixOf,
  Moving,
  useStageChange,
  useStageLoop,
  type Loop,
  type Offset,
  type StageClock,
} from './motion';
import { poseOf, type ChannelTrack } from './tracks';

/** The stages that loop. `out` is the fail beat. */
export type Drawn = Exclude<DangerStage, 'out'>;

const ORDER: readonly Drawn[] = ['calm', 'uneasy', 'danger', 'lastLife'];

export const drawn = (stage: DangerStage): Drawn => (stage === 'out' ? 'lastLife' : stage);

export const saferThan = (stage: Drawn, than: Drawn): boolean => ORDER.indexOf(stage) < ORDER.indexOf(than);

function changeMs(from: Drawn, to: Drawn, reduced: boolean, unhurried?: boolean): number {
  if (reduced) return MOTION.reducedFadeMs;
  if (saferThan(to, from)) return MOTION.reliefMs;
  if (to === 'lastLife') return unhurried ? MOTION.unhurriedLastLifeChangeMs : MOTION.lastLifeChangeMs;
  return unhurried ? MOTION.unhurriedStageChangeMs : MOTION.stageChangeMs;
}

/** Where something in `own` stage's still travels to as that stage leaves for `other`, or from as it arrives. */
export type Travel = (own: Drawn, other: Drawn) => Offset | undefined;

/** A part that goes its own way through one change (#236), before the next stage's art takes over. */
export interface Run<Slot extends string> {
  /** The `data-move` name of the part that runs. It doesn't travel by `partTravel` in this change. */
  part: string;
  /** Its shift from where it is drawn, over `ms`. It must travel (`partTravel`) in other changes. */
  track: ChannelTrack;
  ms: number;
  /** The slots that swap only as it arrives, and how long that takes. The others swap at the start. */
  slots: readonly Slot[];
  arriveMs: number;
}

export interface StagedScene<Slot extends string> {
  /** Starts the layers' test ids. */
  id: string;
  /** Each stage's still, by slot. The `hero` slot is the recurring hero's. */
  stills: Record<Drawn, Partial<Record<Slot, ComponentType<MoveProps>>>>;
  /**
   * Slots that are one piece of art in every stage. A change never fades them: their one layer keeps the old
   * stage's loops while those die down, and takes the new ones as the new round starts.
   */
  held?: readonly Slot[];
  /**
   * Each stage's steady loop: the round its clock takes, and what moves by how much. The keys are the art's
   * `data-move` names, except `body`, which moves the whole hero layer.
   */
  loops: Record<Drawn, { periodMs: number; parts: Readonly<Record<string, Loop>> }>;
  /** How the hero layer travels in a change. */
  heroTravel?: Travel;
  /** How named parts travel in a change. */
  partTravel?: Readonly<Record<string, Travel>>;
  /** Draws the named parts that no stage moves. */
  Move: SceneMove;
  /** A step to a worse stage takes the longer, unhurried times, with a fast crossfade inside (#236). */
  unhurried?: boolean;
  /** The run of a change that has one. It gives the same object each time it is asked. */
  runs?: (from: Drawn, to: Drawn) => Run<Slot> | undefined;
}

/** What a moving part inside a layer needs to know about it. */
const LayerContext = createContext<{
  scene: Pick<StagedScene<string>, 'loops' | 'partTravel' | 'Move' | 'runs'>;
  stage: Drawn;
  clock: StageClock;
  presence: SharedValue<number>;
  /** The other stage of a change in which things travel, or null. */
  towards: Drawn | null;
  /** The run this layer's art is leaving on, and its clock. */
  run?: Run<string>;
  ran: SharedValue<number>;
  /** The part that arrives on the spot. */
  arrives?: string;
} | null>(null);

/** Carries a part along its run; still for any other. */
function Running({ run, clock, children }: { run?: Run<string>; clock: SharedValue<number>; children: ReactNode }) {
  const animatedProps = useAnimatedProps(() => {
    const pose = run ? poseOf(run.track, clock.get() * (run.ms + run.arriveMs)) : null;
    return groupProps(matrixOf(pose?.x ?? 0, pose?.y ?? 0, 0, 1, [0, 0]), 1);
  });
  return <AnimatedG animatedProps={animatedProps}>{children}</AnimatedG>;
}

/** Moves one named part of the ported art, if it moves at this stage. */
function StageMove({ name, children }: { name: string; children: ReactNode }) {
  const { scene, stage, clock, presence, towards, run, ran, arrives } = useContext(LayerContext)!;
  const { Move } = scene;
  const loop = scene.loops[stage].parts[name];
  const travel = scene.partTravel?.[name];
  // A part that travels is always wrapped: a change never remounts it.
  if (!loop && !travel) return <Move name={name}>{children}</Move>;
  const runs = run?.part === name;
  const away = towards && !runs && arrives !== name ? travel?.(stage, towards) : undefined;
  const moved = (
    <Moving loop={loop} clock={clock} away={away} presence={presence}>
      {children}
    </Moving>
  );
  // Wrapped in every layer of a scene with runs, so a run never remounts the part.
  return scene.runs && travel ? (
    <Running run={runs ? run : undefined} clock={ran}>
      {moved}
    </Running>
  ) : (
    moved
  );
}

interface LayerProps {
  scene: StagedScene<string>;
  stage: Drawn;
  slot: string;
  visible: boolean;
  /** The other stage of a change that is playing: the layer fades. Null: it is set at once. */
  other: Drawn | null;
  ms: number;
  /** The fade has a time of its own, and starts `waitMs` in. Null: it lasts the change, as the travel does. */
  swapMs: number | null;
  waitMs?: number;
  run?: Run<string>;
  arrives?: string;
  clock: StageClock;
  reduced: boolean;
  children: ReactNode;
}

/** One stage's part. */
function Layer({ scene, stage, slot, visible, other, ms, swapMs, waitMs = 0, run, arrives, clock, reduced, children }: LayerProps) {
  const fading = other !== null;
  const start = visible && fading ? 0 : 1;
  const presence = useSharedValue(start);
  const paint = useSharedValue(start);
  const ran = useSharedValue(0);
  useEffect(() => {
    const to = visible ? 1 : 0;
    presence.set(fading ? withTiming(to, timing(ms)) : to);
    if (!fading) return paint.set(to);
    if (swapMs === null) return paint.set(withTiming(to, timing(ms)));
    const swap = withTiming(to, { ...timing(swapMs), easing: Easing.linear });
    paint.set(waitMs ? withDelay(waitMs, swap, ReduceMotion.Never) : swap);
  }, [visible, fading, ms, swapMs, waitMs, presence, paint]);
  useEffect(() => {
    if (!run) return;
    ran.set(0);
    // It runs on through the swap, so he is never settled away from his drawn place while he shows.
    ran.set(withTiming(1, { ...timing(run.ms + run.arriveMs), easing: Easing.linear }));
    return () => cancelAnimation(ran);
  }, [run, ran]);
  // Under reduce motion a change is a plain fade: nothing travels.
  const towards = reduced ? null : other;

  return (
    <Moving
      loop={slot === 'hero' ? scene.loops[stage].parts.body : undefined}
      clock={clock}
      away={towards && slot === 'hero' ? scene.heroTravel?.(stage, towards) : undefined}
      presence={presence}
      paint={paint}
      fade
      testID={`${scene.id}-${slot}-${stage}`}
    >
      <LayerContext.Provider value={{ scene, stage, clock, presence, towards, run, ran, arrives }}>{children}</LayerContext.Provider>
    </Moving>
  );
}

/**
 * Follows the stage on screen and returns what draws a slot of it: the current still, and the outgoing one
 * while a change plays. The scene calls it in drawing order, around whatever never changes. As `cut` changes
 * (an Undo), a run under way ends at once.
 */
export function useStages<Slot extends string>(
  scene: StagedScene<Slot>,
  shown: Drawn,
  animate: boolean,
  reduced: boolean,
  cut = 0,
) {
  const runOf = (a: Drawn, b: Drawn) => (reduced ? undefined : scene.runs?.(a, b));
  const usual = (a: Drawn, b: Drawn) => changeMs(a, b, reduced, scene.unhurried);
  const msFor = (a: Drawn, b: Drawn) => {
    const run = runOf(a, b);
    return run ? run.ms + run.arriveMs : usual(a, b);
  };
  const { from, was, over, ms } = useStageChange(shown, animate, msFor, cut, (a, b) => !!runOf(a, b));
  // Through a run the old loops die down as in any change, and the new ones wait for its end.
  const dieMs = was !== null && runOf(was, shown) ? usual(was, shown) : ms;
  const clock = useStageLoop(shown, scene.loops[shown].periodMs, !reduced, ms, dieMs);
  const run = from === null ? undefined : runOf(from, shown);
  /** A run that this change cut off: its runner fades out from where he had got to. */
  const broken = from === null || over === null || over === shown ? undefined : runOf(over, from);
  const fast = from !== null && !!scene.unhurried && !reduced && !saferThan(shown, from);

  // Keyed by stage, so the incoming layer stays mounted when it later becomes the outgoing one.
  return function drawSlot(name: Slot) {
    if (scene.held?.includes(name)) {
      const stage = from ?? shown;
      const Part: ComponentType<MoveProps> = scene.stills[stage][name]!;
      return (
        <Layer key="held" scene={scene} stage={stage} slot={name} visible other={null} ms={ms} swapMs={null} clock={clock} reduced={reduced}>
          <Part Move={StageMove} />
        </Layer>
      );
    }
    const changes = from !== null && scene.stills[from][name] !== scene.stills[shown][name];
    const layers = changes ? [from, shown] : [shown];
    if (broken?.slots.includes(name)) layers.unshift(over!);
    const waits = !!run?.slots.includes(name);
    // The sky's tint fades over the whole change; all else swaps at its start, or as a runner arrives.
    const swapMs = waits ? run!.arriveMs : fast && name !== 'tint' ? MOTION.stageCrossfadeMs : null;
    return layers.map((s) => {
      const Part: ComponentType<MoveProps> | undefined = scene.stills[s][name];
      return Part ? (
        <Layer
          key={s}
          scene={scene}
          stage={s}
          slot={name}
          visible={s === shown}
          other={!changes ? null : s === shown ? from : shown}
          ms={ms}
          swapMs={swapMs}
          waitMs={waits ? run!.ms : 0}
          run={s === over && broken?.slots.includes(name) ? broken : s === from && waits ? run : undefined}
          arrives={s === shown && waits ? run!.part : undefined}
          clock={clock}
          reduced={reduced}
        >
          <Part Move={StageMove} />
        </Layer>
      ) : null;
    });
  };
}
