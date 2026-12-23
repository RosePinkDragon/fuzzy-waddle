/**
 * The stage player of a living scene (#189, shared by themes since #202): each stage's still in named slots,
 * each on a layer that crossfades into the next stage's, with a loop clock per stage and parts that travel
 * across a change. A theme gives it the art and the numbers. It only ever animates opacity and transform.
 */
import { createContext, useContext, useEffect, type ComponentType, type ReactNode } from 'react';
import { useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { timing } from '@/components/motion';
import type { DangerStage } from '@/game/danger';
import { MOTION } from '@/themes/motion';

import type { MoveProps, SceneMove } from '../move';
import { Moving, useStageChange, useStageLoop, type Loop, type Offset, type StageClock } from './motion';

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
  /** A step to a worse stage takes the longer, unhurried times (#236). */
  unhurried?: boolean;
}

/** What a moving part inside a layer needs to know about it. */
const LayerContext = createContext<{
  scene: Pick<StagedScene<string>, 'loops' | 'partTravel' | 'Move'>;
  stage: Drawn;
  clock: StageClock;
  presence: SharedValue<number>;
  /** The other stage of a change in which things travel, or null. */
  towards: Drawn | null;
} | null>(null);

/** Moves one named part of the ported art, if it moves at this stage. */
function StageMove({ name, children }: { name: string; children: ReactNode }) {
  const { scene, stage, clock, presence, towards } = useContext(LayerContext)!;
  const { Move } = scene;
  const loop = scene.loops[stage].parts[name];
  const travel = scene.partTravel?.[name];
  // A part that travels is always wrapped: a change never remounts it.
  if (!loop && !travel) return <Move name={name}>{children}</Move>;
  return (
    <Moving loop={loop} clock={clock} away={towards ? travel?.(stage, towards) : undefined} presence={presence}>
      {children}
    </Moving>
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
  clock: StageClock;
  reduced: boolean;
  children: ReactNode;
}

/** One stage's part. */
function Layer({ scene, stage, slot, visible, other, ms, clock, reduced, children }: LayerProps) {
  const fading = other !== null;
  const presence = useSharedValue(visible && fading ? 0 : 1);
  useEffect(() => {
    const to = visible ? 1 : 0;
    presence.set(fading ? withTiming(to, timing(ms)) : to);
  }, [visible, fading, ms, presence]);
  // Under reduce motion a change is a plain fade: nothing travels.
  const towards = reduced ? null : other;

  return (
    <Moving
      loop={slot === 'hero' ? scene.loops[stage].parts.body : undefined}
      clock={clock}
      away={towards && slot === 'hero' ? scene.heroTravel?.(stage, towards) : undefined}
      presence={presence}
      fade
      testID={`${scene.id}-${slot}-${stage}`}
    >
      <LayerContext.Provider value={{ scene, stage, clock, presence, towards }}>{children}</LayerContext.Provider>
    </Moving>
  );
}

/**
 * Follows the stage on screen and returns what draws a slot of it: the current still, and the outgoing one
 * while a change plays. The scene calls it in drawing order, around whatever never changes.
 */
export function useStages<Slot extends string>(scene: StagedScene<Slot>, shown: Drawn, animate: boolean, reduced: boolean) {
  const { from, ms } = useStageChange(shown, animate, (a, b) => changeMs(a, b, reduced, scene.unhurried));
  const clock = useStageLoop(shown, scene.loops[shown].periodMs, !reduced, ms);

  // Keyed by stage, so the incoming layer stays mounted when it later becomes the outgoing one.
  return function drawSlot(name: Slot) {
    if (scene.held?.includes(name)) {
      const stage = from ?? shown;
      const Part: ComponentType<MoveProps> = scene.stills[stage][name]!;
      return (
        <Layer key="held" scene={scene} stage={stage} slot={name} visible other={null} ms={ms} clock={clock} reduced={reduced}>
          <Part Move={StageMove} />
        </Layer>
      );
    }
    const changes = from !== null && scene.stills[from][name] !== scene.stills[shown][name];
    return (changes ? [from, shown] : [shown]).map((s) => {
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
          clock={clock}
          reduced={reduced}
        >
          <Part Move={StageMove} />
        </Layer>
      ) : null;
    });
  };
}
