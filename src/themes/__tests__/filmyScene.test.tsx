/** #188: the Filmy stage stills, their labels and the crossfade between them. */
/// <reference types="node" />
import { act, render, screen } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';
import Svg from 'react-native-svg';

import type { DangerStage } from '@/game/danger';
import { lifeMarks } from '@/game/difficulty';
import { sharedValueSets } from '../../../__mocks__/react-native-reanimated';

import { MOTION } from '../motion';
import { filmyGameLabel } from '../scenes/filmy/FilmyGame';
import { THEMES, THEME_ORDER } from '../themes';

const STAGES: DangerStage[] = ['calm', 'uneasy', 'danger', 'lastLife', 'out'];
const MOCKUPS = { calm: 'Calm', uneasy: 'Uneasy', danger: 'Danger', lastLife: 'LastLife', out: 'LastLife' };

const mockup = (stage: DangerStage) =>
  fs.readFileSync(path.resolve(__dirname, `../../../design/source/Filmy${MOCKUPS[stage]}.dc.html`), 'utf8');
const label = (stage: DangerStage) => /viewBox="0 0 366 200"[^>]*aria-label="([^"]*)"/.exec(mockup(stage))![1];
/** The hero's arms, body and legs as the mockup draws them: the path with the cream line. */
const pose = (stage: DangerStage) => /d="([^"]*)" fill="none" stroke="#FFF4DC" stroke-width="4"/.exec(mockup(stage))![1];

const scene = (stage: DangerStage, animate = false, theme: (typeof THEME_ORDER)[number] = 'filmy') => {
  const Scene = THEMES[theme].scenes.Game;
  return (
    <Svg>
      <Scene marks={lifeMarks('medium', 0)} stage={stage} animate={animate} />
    </Svg>
  );
};

const tree = () => JSON.stringify(screen.toJSON());
/** The stages whose hero is mounted, bottom first. */
const mounted = () => [...tree().matchAll(/"filmy-hero-(\w+)"/g)].map((m) => m[1]);
const fadeTo = (to: number) => ({ kind: 'timing', to, duration: MOTION.reducedFadeMs, reduceMotion: 'never' });

beforeEach(() => {
  sharedValueSets.length = 0;
});
afterEach(() => {
  jest.useRealTimers();
});

describe('the Filmy game scene', () => {
  it.each(STAGES)('draws the approved pose and label at %s', async (stage) => {
    await render(scene(stage));
    const drawn = tree();
    expect(drawn).toContain(pose(stage));
    for (const other of STAGES) if (pose(other) !== pose(stage)) expect(drawn).not.toContain(pose(other));
    expect(mounted()).toEqual([stage === 'out' ? 'lastLife' : stage]);
    expect(THEMES.filmy.scenes.gameLabelFor?.(stage)).toBe(label(stage));
  });

  it('has a different label for each still, and the calm one by default', () => {
    expect(new Set(STAGES.map(filmyGameLabel)).size).toBe(4);
    expect(THEMES.filmy.scenes.labels.game).toBe(label('calm'));
  });

  it.each(STAGES)('has no writing at %s', async (stage) => {
    await render(scene(stage));
    const texts = (node: unknown): string[] => {
      if (typeof node === 'string') return [node];
      const { type, children } = node as { type: string; children: unknown[] | null };
      return [...(/Text|TSpan/.test(type) ? [type] : []), ...(children ?? []).flatMap(texts)];
    };
    expect(texts(screen.toJSON())).toEqual([]);
  });

  it('crossfades a stage change, then drops the outgoing pose', async () => {
    jest.useFakeTimers();
    const hook = await render(scene('calm'));
    await hook.rerender(scene('uneasy', true));
    expect(mounted()).toEqual(['calm', 'uneasy']);
    expect(sharedValueSets).toContainEqual(fadeTo(0));
    expect(sharedValueSets).toContainEqual(fadeTo(1));
    await act(async () => jest.advanceTimersByTime(MOTION.reducedFadeMs));
    expect(mounted()).toEqual(['uneasy']);
  });

  it('never keeps more than the current and outgoing poses, even mid-fade', async () => {
    jest.useFakeTimers();
    const hook = await render(scene('calm'));
    await hook.rerender(scene('uneasy', true));
    await hook.rerender(scene('danger', true));
    expect(mounted()).toEqual(['uneasy', 'danger']);
    // Lives won back before the fade ends.
    await hook.rerender(scene('uneasy', true));
    expect(mounted()).toEqual(['danger', 'uneasy']);
    await act(async () => jest.advanceTimersByTime(MOTION.reducedFadeMs));
    expect(mounted()).toEqual(['uneasy']);
  });

  it('snaps when it may not animate', async () => {
    const hook = await render(scene('danger'));
    await hook.rerender(scene('calm'));
    expect(mounted()).toEqual(['calm']);
    expect(sharedValueSets.filter((v) => typeof v !== 'number')).toEqual([]);
  });

  it('holds the last-life still when the run is over, without a fade', async () => {
    const hook = await render(scene('lastLife'));
    await hook.rerender(scene('out', true));
    expect(mounted()).toEqual(['lastLife']);
    expect(sharedValueSets.filter((v) => typeof v !== 'number')).toEqual([]);
  });
});

describe('the other themes', () => {
  it.each(THEME_ORDER.filter((id) => id !== 'filmy'))('%s draws the same scene at every stage', async (id) => {
    const hook = await render(scene('calm', false, id));
    const calm = tree();
    for (const stage of STAGES) {
      await hook.rerender(scene(stage, true, id));
      expect(tree()).toBe(calm);
    }
    expect(THEMES[id].scenes.gameLabelFor).toBeUndefined();
  });
});
