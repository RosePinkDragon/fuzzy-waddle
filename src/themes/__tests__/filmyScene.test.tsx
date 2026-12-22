/** #188: the Filmy stage stills and their labels. Their motion (#189) is in filmyMotion.test.tsx. */
/// <reference types="node" />
import { render, screen } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';
import Svg from 'react-native-svg';

import type { DangerStage } from '@/game/danger';
import { lifeMarks } from '@/game/difficulty';

import { filmyGameLabel } from '../scenes/filmy/FilmyGame';
import { THEMES, THEME_ORDER } from '../themes';

const STAGES: DangerStage[] = ['calm', 'uneasy', 'danger', 'lastLife', 'out'];
/** `out` has no still of its own: it is the fail beat. */
const STILL_STAGES = STAGES.filter((s) => s !== 'out');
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

describe('the Filmy game scene', () => {
  it.each(STILL_STAGES)('draws the approved pose and label at %s', async (stage) => {
    await render(scene(stage));
    const drawn = tree();
    expect(drawn).toContain(pose(stage));
    for (const other of STAGES) if (pose(other) !== pose(stage)) expect(drawn).not.toContain(pose(other));
    expect(mounted()).toEqual([stage]);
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
});

describe('the other themes', () => {
  // Safar, Cricket and Tyohar have stages of their own (safarScene, cricketScene and tyoharScene tests).
  it.each(THEME_ORDER.filter((id) => !['filmy', 'safar', 'cricket', 'tyohar'].includes(id)))('%s draws the same scene at every stage', async (id) => {
    const hook = await render(scene('calm', false, id));
    const calm = tree();
    for (const stage of STAGES) {
      await hook.rerender(scene(stage, true, id));
      expect(tree()).toBe(calm);
    }
    expect(THEMES[id].scenes.gameLabelFor).toBeUndefined();
  });
});
