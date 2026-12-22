/** #214: Safar's toy train leaves the screen and returns after a random gap, on the UI thread alone. */
/// <reference types="node" />
import { act, render, screen } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';
import { Profiler } from 'react';
import Svg from 'react-native-svg';

import type { DangerStage } from '@/game/danger';
import { lifeMarks } from '@/game/difficulty';
import {
  animatedPropsUpdaters,
  cancelled,
  ReduceMotion,
  sharedValueSets,
} from '../../../__mocks__/react-native-reanimated';

import { MOTION } from '../motion';
import { TRAIN } from '../scenes/safar/SafarValley';
import { THEMES } from '../themes';

let mockReduced = false;
const mockListeners = new Set<() => void>();
jest.mock('@/lib/reducedMotion', () => ({
  reducedMotion: {
    get: () => mockReduced,
    subscribe: (listener: () => void) => {
      mockListeners.add(listener);
      return () => mockListeners.delete(listener);
    },
  },
}));
const setReduced = (reduced: boolean) =>
  act(async () => {
    mockReduced = reduced;
    mockListeners.forEach((listener) => listener());
  });

const scene = (stage: DangerStage, animate = false) => {
  const Scene = THEMES.safar.scenes.Game;
  return (
    <Svg>
      <Scene marks={lifeMarks('medium', 0)} stage={stage} animate={animate} />
    </Svg>
  );
};

interface Pass {
  to: number;
  duration: number;
  reduceMotion: ReduceMotion;
  easing: (t: number) => number;
  callback: (finished?: boolean) => void;
}
const isPass = (v: unknown): v is Pass => typeof v === 'object' && v !== null && 'callback' in v;
/** Every pass of the train started so far, oldest first, with the shift it was started from. */
const passes = () =>
  sharedValueSets.flatMap((v, i) => (isPass(v) ? [{ ...v, from: sharedValueSets[i - 1] as number }] : []));
const lastPass = () => passes()[passes().length - 1];
const finish = () => act(async () => lastPass().callback(true));

/** Art units a millisecond: 30 a second. */
const SPEED = 30 / 1000;

interface Shared {
  get: () => unknown;
  set: (shift: number) => void;
}
type Updater = (() => { matrix: number[]; opacity: number }) & { __closure: unknown };
/** The train's shift, and the worklet that draws its group there: the one reading a value that holds a pass. */
const train = () => {
  for (const update of animatedPropsUpdaters as Updater[]) {
    const at = Object.values(update.__closure as object).find(
      (v): v is Shared => typeof v?.get === 'function' && isPass(v.get()),
    );
    if (at) return { at, update };
  }
  throw new Error('No worklet reads the train');
};

/** The train's left and right edges in its still, from the ported art. */
const trainEdges = () => {
  const art = fs.readFileSync(path.resolve(__dirname, '../scenes/ported/SafarCalmScene.tsx'), 'utf8');
  const group = /<Move name="train">([\s\S]*?)<\/Move>/.exec(art)![1];
  const xs: number[] = [];
  for (const [, x, rest] of group.matchAll(/M(\d+) \d+((?:[hvlz]-?\d*)*)/g)) {
    let at = Number(x);
    xs.push(at);
    for (const [, command, n] of rest.matchAll(/([hl])(-?\d+)/g)) {
      if (command === 'h') xs.push((at += Number(n)));
    }
  }
  return [Math.min(...xs), Math.max(...xs)] as const;
};

beforeEach(() => {
  mockReduced = false;
  sharedValueSets.length = 0;
  animatedPropsUpdaters.length = 0;
  cancelled.length = 0;
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('the Safar train', () => {
  it('sets off from where the still has it and leaves at 30 units a second', async () => {
    await render(scene('calm'));
    expect(passes()).toHaveLength(1);
    const [first] = passes();
    expect(first.from).toBe(0);
    expect(first.to).toBe(TRAIN.leaves);
    expect(first.duration).toBeCloseTo(TRAIN.leaves / SPEED);
    // Steady, and not skipped to the end by Reanimated's own reading of the system setting.
    expect(first.easing(0.25)).toBe(0.25);
    expect(first.reduceMotion).toBe(ReduceMotion.Never);
  });

  it('leaves the art fully, and comes back from fully outside it', async () => {
    const [left, right] = trainEdges();
    expect([left, right]).toEqual([57, 167]);
    expect(left + TRAIN.leaves).toBeGreaterThanOrEqual(366);
    expect(right + TRAIN.enters).toBeLessThanOrEqual(0);
    expect((TRAIN.leaves - TRAIN.enters) / MOTION.safarTrainRunMs).toBeCloseTo(SPEED);
    expect(MOTION.safarTrainRunMs).toBe(16000);
  });

  it.each([
    [0, 4000],
    [0.5, 8000],
    [0.999999, 12000],
  ])('waits between 4 and 12 s out of sight: a draw of %f is %i ms', async (draw, gap) => {
    jest.spyOn(Math, 'random').mockReturnValue(draw);
    await render(scene('calm'));
    await finish();
    const next = lastPass();
    expect(next.to).toBe(TRAIN.leaves);
    // The wait is travelled off screen, then the 16 s crossing.
    expect((TRAIN.enters - next.from) / SPEED).toBeCloseTo(gap, 1);
    expect(next.duration).toBeCloseTo(gap + MOTION.safarTrainRunMs, 1);
    expect((next.to - next.from) / next.duration).toBeCloseTo(SPEED);
  });

  it('picks a new gap for every pass', async () => {
    const draw = jest.spyOn(Math, 'random');
    for (const value of [0.1, 0.9, 0.4]) draw.mockReturnValueOnce(value);
    await render(scene('calm'));
    for (let i = 0; i < 3; i++) await finish();
    const gaps = passes()
      .slice(1)
      .map((p) => Math.round(p.duration - MOTION.safarTrainRunMs));
    expect(gaps).toEqual([4800, 11200, 7200]);
  });

  it('carries the train art, sideways and nothing else', async () => {
    await render(scene('calm'));
    const drawnTrain = JSON.stringify(screen.getByTestId('safar-train').toJSON());
    expect(drawnTrain).toContain('M60 94h24v8h-24z');
    expect(drawnTrain).toContain('M156 86h5v3h-5z');

    const { at, update } = train();
    at.set(-100);
    expect(update()).toEqual({ matrix: [1, 0, 0, 1, -100, 0], opacity: 1 });
  });

  it('gives React nothing to render, however many passes it makes', async () => {
    const commits = jest.fn();
    await render(
      <Profiler id="safar" onRender={commits}>
        {scene('calm')}
      </Profiler>,
    );
    commits.mockClear();
    for (let i = 0; i < 20; i++) await finish();
    expect(passes()).toHaveLength(21);
    expect(commits).not.toHaveBeenCalled();
  });

  it('carries on through stage changes and the fall, never starting over', async () => {
    jest.useFakeTimers();
    const hook = await render(scene('calm'));
    for (const stage of ['uneasy', 'danger', 'lastLife', 'danger', 'out'] as const) {
      await hook.rerender(scene(stage, true));
      await act(async () => void jest.advanceTimersByTime(MOTION.lastLifeChangeMs));
    }
    expect(passes()).toHaveLength(1);
    expect(cancelled).not.toContain(train().at);
    expect(screen.getByTestId('safar-train')).toBeTruthy();
  });

  it('is cancelled and parked on leaving the screen, and nothing starts it again', async () => {
    const hook = await render(scene('calm'));
    await finish();
    const running = lastPass();
    const { at } = train();
    sharedValueSets.length = 0;
    await hook.unmount();
    expect(cancelled).toContain(at);
    // Parked at its still.
    expect(sharedValueSets).toContain(0);
    // Reanimated ends a cancelled animation by calling it back with false.
    running.callback(false);
    expect(passes()).toHaveLength(0);
  });

  it('is cancelled and parked when reduce motion is turned on, and sets off again when it is turned off', async () => {
    await render(scene('calm'));
    const running = lastPass();
    const { at } = train();
    sharedValueSets.length = 0;
    cancelled.length = 0;
    await setReduced(true);
    expect(cancelled).toContain(at);
    expect(sharedValueSets[sharedValueSets.length - 1]).toBe(0);
    running.callback(false);
    expect(passes()).toHaveLength(0);

    await setReduced(false);
    expect(passes()).toHaveLength(1);
    expect(lastPass().from).toBe(0);
  });

  it('never leaves under reduce motion', async () => {
    mockReduced = true;
    await render(scene('calm'));
    expect(passes()).toEqual([]);
  });
});
