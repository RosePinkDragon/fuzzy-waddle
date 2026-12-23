/** #236: the monkey's run, the fast crossfade and a fast next guess, as they look on the clock. */
import { act, render, screen } from '@testing-library/react-native';
import Svg from 'react-native-svg';

import type { DangerStage } from '@/game/danger';
import { lifeMarks } from '@/game/difficulty';

import { MOTION } from '../motion';
import { SafarGame } from '../scenes/safar/SafarGame';
import { fuseSplit, KNOTS, SPARK_HOME, UNLIT } from '../scenes/tyohar/Fuse';
import { TyoharGame } from '../scenes/tyohar/TyoharGame';
import { visible } from './storyboard';

let mockReduced = false;
jest.mock('@/lib/reducedMotion', () => ({
  reducedMotion: { get: () => mockReduced, subscribe: () => () => {} },
}));
jest.mock('react-native-reanimated', () => jest.requireActual('./storyboard').timelineReanimated());
const { Tick, sets } = jest.requireMock('react-native-reanimated');

beforeAll(async () => {
  // At four lives the spark is where its art is drawn.
  const hook = await render(
    <Svg>
      <TyoharGame marks={lifeMarks('medium', 3, 7)} stage="uneasy" animate={false} />
    </Svg>,
  );
  drawnAt = sparkAt();
  await hook.unmount();
});
beforeEach(() => {
  mockReduced = false;
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

/** The lives each stage is shown at here, of a run's seven. */
const LIVES: Record<DangerStage, number> = { calm: 6, uneasy: 5, danger: 3, lastLife: 1, out: 0 };

interface Now {
  stage: DangerStage;
  left?: number;
  undos?: number;
  solved?: boolean;
}

/** A game scene that a test steps through time. */
async function play(Scene: typeof TyoharGame, first: DangerStage) {
  let tick = 0;
  let last: Now = { stage: first };
  const view = ({ stage, left = LIVES[stage], undos = 0, solved = false }: Now, animate = true) => {
    const facts = { openTiles: 0, totalTiles: 7, livesLost: 7 - left, maxLives: 7, solved };
    return (
      <Tick.Provider value={(tick += 1)}>
        <Svg>
          <Scene
            marks={lifeMarks('medium', 7 - left, 7)}
            stage={stage}
            animate={animate}
            facts={facts}
            moment={{ undos, undone: undos > 0, solvedFrom: solved ? { ...facts, solved: false } : undefined }}
          />
        </Svg>
      </Tick.Provider>
    );
  };
  const hook = await render(view(last, false));
  const draw = () => hook.rerender(view(last));
  return {
    /** What the game shows next, at the time it is now. */
    async to(next: Now) {
      last = next;
      await draw();
      // Once more, to see what its effects set going.
      await draw();
    },
    /** Lets `ms` pass and draws what is then on screen. */
    async wait(ms: number) {
      await act(async () => void jest.advanceTimersByTime(ms));
      await draw();
    },
  };
}

interface Node {
  type: string;
  props: Record<string, unknown>;
  children: (Node | string)[] | null;
}
const nodes = (node: unknown): Node[] => {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(nodes);
  const n = node as Node;
  return [n, ...(n.children ?? []).flatMap(nodes)];
};
const byId = (id: string) => nodes(screen.toJSON()).find((n) => n.props.testID === id);
/** How much of a layer shows, to two places; null once it is gone. */
const shows = (id: string) => {
  const layer = byId(id);
  return layer ? Math.round((layer.props.opacity as number) * 100) / 100 : null;
};
/** How far a shape of a layer, found by its numbers, is from where it is drawn. */
const shift = (id: string, what: string) => {
  const shape = visible(byId(id)).find((s) => s.what === what)!;
  // `+ 0` turns a -0 into 0.
  return [Math.round(shape.at[4] * 10) / 10 + 0, Math.round(shape.at[5] * 10) / 10 + 0];
};
/** The calm monkey's body. */
const monkey = () => shift('tyohar-monkey-calm', '    288 165  8.5 10');
const fuse = () => byId('fuse-unburnt')!.props.d;
const sparkAt = (stage: DangerStage = 'uneasy') => visible(byId(`tyohar-spark-${stage}`))[0].at.slice(4);
/** Where the spark's first shape is drawn, before any move. */
let drawnAt: number[];
const whole = fuseSplit(UNLIT).unburnt;
const home = (place: number) => [
  drawnAt[0] + KNOTS[UNLIT - place][0] - SPARK_HOME[0],
  drawnAt[1] + KNOTS[UNLIT - place][1] - SPARK_HOME[1],
];

const RUN_END = MOTION.tyoharRunMs + MOTION.tyoharRunArriveMs;

// design/source/SlowerScenes.md, "The monkey's run".
describe("the monkey's run", () => {
  it('is one solid monkey in five small hops, at a steady pace after he sets off', async () => {
    const scene = await play(TyoharGame, 'calm');
    await scene.to({ stage: 'uneasy' });
    let at = 0;
    const to = async (t: number) => {
      await scene.wait(t - at);
      at = t;
    };
    for (const [t, x, y] of [
      [0, 0, 0],
      [140, -10.3, -6],
      [200, -21, -4.9],
      [280, -38.2, 0],
      [650, -117.5, -5.2],
      [1100, -214, -1.7],
      [1260, -239, -6],
      [1400, -246, 0],
    ] as const) {
      await to(t);
      const [gotX, gotY] = monkey();
      // Only the hops and the last bit are not plain straight lines.
      expect([t, gotX]).toEqual([t, expect.closeTo(x, 0)]);
      expect([t, gotY]).toEqual([t, expect.closeTo(y, 0)]);
      expect([t, shows('tyohar-monkey-calm'), shows('tyohar-monkey-uneasy'), shows('tyohar-spark-uneasy')]).toEqual([t, 1, 0, 0]);
      // Burnt up to the spark as he gets there.
      expect([t, fuse()]).toEqual([t, t < MOTION.tyoharRunMs ? whole : fuseSplit(5).unburnt]);
    }
  });

  it('swaps to the uneasy monkey on the spot from 1400 to 1520, as the spark lights', async () => {
    const scene = await play(TyoharGame, 'calm');
    await scene.to({ stage: 'uneasy' });
    await scene.wait(1460);
    expect([shows('tyohar-monkey-calm'), shows('tyohar-monkey-uneasy'), shows('tyohar-spark-uneasy')]).toEqual([0.5, 0.5, 0.5]);
    expect(monkey()).toEqual([-246, 0]);
    expect(shift('tyohar-monkey-uneasy', '    42 165  8.5 10')).toEqual([0, 0]);
    expect(fuse()).toBe(fuseSplit(5).unburnt);
    expect(sparkAt()).toEqual(home(5));
    await scene.wait(60);
    expect([shows('tyohar-monkey-calm'), shows('tyohar-monkey-uneasy'), shows('tyohar-spark-uneasy')]).toEqual([null, 1, 1]);
  });

  it('leaves the hero to turn in the first 200 ms', async () => {
    const scene = await play(TyoharGame, 'calm');
    await scene.to({ stage: 'uneasy' });
    await scene.wait(50);
    // Steadily, from the start.
    expect([shows('tyohar-hero-calm'), shows('tyohar-hero-uneasy')]).toEqual([0.75, 0.25]);
    await scene.wait(150);
    expect([shows('tyohar-hero-calm'), shows('tyohar-hero-uneasy')]).toEqual([0, 1]);
  });

  it('has the old loops die over 800 ms, and starts the uneasy ones at 1520', async () => {
    const scene = await play(TyoharGame, 'calm');
    sets.length = 0;
    await scene.to({ stage: 'uneasy' });
    // The loops' amplitude, and the flame of the diya that went out.
    const dying = (sets as { kind?: string; to?: number; duration?: number }[]).filter(
      (v) => v.kind === 'timing' && v.to === 0 && v.duration === MOTION.unhurriedStageChangeMs,
    );
    expect(dying).toHaveLength(2);
    const uneasyLoop = () => (sets as unknown[]).filter((v) => (v as { animation?: { duration?: number } }).animation?.duration === MOTION.tyoharUneasyLoopMs);
    await scene.wait(RUN_END - 1);
    expect(uneasyLoop()).toEqual([]);
    await scene.wait(1);
    expect(uneasyLoop()).toHaveLength(1);
  });

  it('does not play under reduce motion: a 150 ms fade', async () => {
    mockReduced = true;
    const scene = await play(TyoharGame, 'calm');
    await scene.to({ stage: 'uneasy' });
    expect(monkey()).toEqual([0, 0]);
    await scene.wait(MOTION.reducedFadeMs);
    expect([shows('tyohar-monkey-calm'), shows('tyohar-monkey-uneasy'), shows('tyohar-spark-uneasy')]).toEqual([null, 1, 1]);
    expect(fuse()).toBe(fuseSplit(5).unburnt);
  });
});

describe('a fast next guess', () => {
  it('in the same stage leaves the monkey running, then lights the spark where the lives are, with no run', async () => {
    const scene = await play(TyoharGame, 'calm');
    await scene.to({ stage: 'uneasy' });
    await scene.wait(600);
    await scene.to({ stage: 'uneasy', left: 4 });
    await scene.wait(500);
    expect(monkey()[0]).toBeCloseTo(-214, 0);
    expect([shows('tyohar-spark-uneasy'), fuse()]).toEqual([0, whole]);
    await scene.wait(300);
    expect([fuse(), sparkAt()]).toEqual([fuseSplit(4).unburnt, home(4)]);
  });

  it('after 1400 ms runs the spark on as usual', async () => {
    const scene = await play(TyoharGame, 'calm');
    await scene.to({ stage: 'uneasy' });
    await scene.wait(1600);
    await scene.to({ stage: 'uneasy', left: 4 });
    // It starts from where it was.
    expect(sparkAt()).toEqual(home(5));
    await scene.wait(MOTION.unhurriedStageChangeMs);
    expect(sparkAt()).toEqual(home(4));
  });

  it('to the next stage mid-run drops the run: he fades from where he is as the danger monkey comes, the spark lit', async () => {
    const scene = await play(TyoharGame, 'calm');
    await scene.to({ stage: 'uneasy' });
    await scene.wait(600);
    const [x] = monkey();
    await scene.to({ stage: 'danger' });
    expect([shows('tyohar-monkey-calm'), shows('tyohar-monkey-uneasy'), shows('tyohar-monkey-danger')]).toEqual([1, 0, 0]);
    // Lit at once, at the place of the lives left, and not running there.
    expect([shows('tyohar-spark-danger'), fuse(), sparkAt('danger')]).toEqual([1, fuseSplit(3).unburnt, home(3)]);
    await scene.wait(100);
    expect([shows('tyohar-monkey-calm'), shows('tyohar-monkey-uneasy'), shows('tyohar-monkey-danger')]).toEqual([0.5, 0, 0.5]);
    // Not back at the bomb.
    expect(monkey()[0]).toBeLessThanOrEqual(x);
    await scene.wait(100);
    expect([shows('tyohar-monkey-calm'), shows('tyohar-monkey-uneasy'), shows('tyohar-monkey-danger')]).toEqual([0, 0, 1]);
    await scene.wait(MOTION.unhurriedStageChangeMs);
    expect([shows('tyohar-monkey-calm'), shows('tyohar-monkey-uneasy'), shows('tyohar-monkey-danger')]).toEqual([null, null, 1]);
  });

  it('that is an Undo ends the run at the stage picture at once', async () => {
    const scene = await play(TyoharGame, 'calm');
    await scene.to({ stage: 'uneasy', left: 4 });
    await scene.wait(600);
    await scene.to({ stage: 'uneasy', left: 5, undos: 1 });
    expect([shows('tyohar-monkey-calm'), shows('tyohar-monkey-uneasy'), shows('tyohar-spark-uneasy')]).toEqual([null, 1, 1]);
    expect(shift('tyohar-monkey-uneasy', '    42 165  8.5 10')).toEqual([0, 0]);
    // The Undo's own run back.
    expect(sparkAt()).toEqual(home(4));
    await scene.wait(MOTION.undoSparkMs);
    expect([sparkAt(), fuse()]).toEqual([home(5), fuseSplit(5).unburnt]);
  });

  it('that solves the word leaves the fuse burnt to the stage', async () => {
    const scene = await play(TyoharGame, 'calm');
    await scene.to({ stage: 'uneasy' });
    await scene.wait(600);
    await scene.to({ stage: 'uneasy', solved: true });
    expect(byId('tyohar-monkey-calm')).toBeUndefined();
    expect(fuse()).toBe(fuseSplit(5).unburnt);
  });
});

describe('the crossfade inside a slower change', () => {
  it('swaps the art in 200 ms, then the new art travels in full view', async () => {
    const scene = await play(SafarGame, 'danger');
    await scene.to({ stage: 'lastLife' });
    await scene.wait(100);
    expect([shows('safar-hero-danger'), shows('safar-hero-lastLife')]).toEqual([0.5, 0.5]);
    await scene.wait(100);
    expect([shows('safar-hero-danger'), shows('safar-hero-lastLife')]).toEqual([0, 1]);
    // Still on his way down to the rope, and the halves of the deck on their way.
    const layer = () => (byId('safar-hero-lastLife')!.props.matrix as number[])[5];
    const dropping = layer();
    expect(dropping).toBeLessThan(-5);
    // The sky's tint takes the whole change.
    expect(shows('safar-tint-lastLife')).toBeLessThan(0.2);
    await scene.wait(700);
    expect(layer()).toBeCloseTo(0);
    expect(shows('safar-tint-lastLife')).toBe(1);
  });

  it('is the whole change on a step back to safety', async () => {
    const scene = await play(SafarGame, 'lastLife');
    await scene.to({ stage: 'danger' });
    await scene.wait(MOTION.reliefMs / 2);
    expect(shows('safar-hero-danger')).toBe(0.5);
  });
});
