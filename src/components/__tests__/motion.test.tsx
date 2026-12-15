/**
 * #112: the tile pop and the stamp drop each have a reduced path. `useReduceMotion` is mocked, and the root
 * Reanimated mock (`__mocks__/react-native-reanimated.ts`) records what each `entering` asked for.
 */
import { render, screen } from '@testing-library/react-native';
import { ReduceMotion } from 'react-native-reanimated';

import { Stamp } from '../Stamp';
import { ThemeProvider } from '../ThemeContext';
import { Tiles } from '../Tiles';
import { stampEntering, tileEntering, timing } from '../motion';
import { MOTION } from '@/themes/motion';
import { THEMES } from '@/themes/themes';

let mockReduced = false;
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduced }));
jest.setTimeout(30000);

const POP = { kind: 'ZoomIn', ms: MOTION.tilePopMs, reduceMotionV: ReduceMotion.Never };
const DROP = { kind: 'ZoomIn', ms: MOTION.stampDropMs, reduceMotionV: ReduceMotion.Never };
const FADE = { kind: 'FadeIn', ms: MOTION.reducedFadeMs, reduceMotionV: ReduceMotion.Never };

const theme = THEMES.filmy;
const wrap = (ui: React.ReactElement) => <ThemeProvider value={theme}>{ui}</ThemeProvider>;

interface Host {
  type: string;
  props: Record<string, any>;
  children: (Host | string)[] | null;
}

/** Every host element of the current render, depth first. */
function hosts(): Host[] {
  const out: Host[] = [];
  const walk = (n: Host | string | null) => {
    if (n == null || typeof n === 'string') return;
    out.push(n);
    n.children?.forEach(walk);
  };
  const tree = screen.toJSON() as unknown as Host | Host[] | null;
  [tree].flat().forEach((n) => walk(n as Host | null));
  return out;
}

const textOf = (n: Host): string => (n.children ?? []).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');

/** The `entering` of every revealed tile, in order. */
const tileEnterings = () => hosts().filter((n) => 'entering' in n.props).map((n) => n.props.entering);

beforeEach(() => {
  mockReduced = false;
});

describe('entering builders', () => {
  it('pick the normal or reduced form and never defer to Reanimated', () => {
    expect(tileEntering(false)).toMatchObject(POP);
    expect(tileEntering(true)).toMatchObject(FADE);
    expect(stampEntering(false)).toMatchObject(DROP);
    expect(stampEntering(true)).toMatchObject(FADE);
  });

  it('hand back the same object each time, built once', () => {
    expect(tileEntering(false)).toBe(tileEntering(false));
    expect(stampEntering(true)).toBe(stampEntering(true));
  });

  it('builds timing options with the app timing and no Reanimated reduce-motion', () => {
    expect(timing(MOTION.tilePopMs)).toEqual({ duration: MOTION.tilePopMs, reduceMotion: ReduceMotion.Never });
  });
});

describe('Tiles', () => {
  const props = { answer: 'KOLKATA', maxWidth: 340 };

  it('pops a revealed tile when reduce motion is off', async () => {
    await render(wrap(<Tiles {...props} shown={new Set(['K', 'A'])} />));
    const e = tileEnterings();
    expect(e).toHaveLength(4);
    e.forEach((x) => expect(x).toMatchObject(POP));
  });

  it('fades a revealed tile when reduce motion is on', async () => {
    mockReduced = true;
    await render(wrap(<Tiles {...props} shown={new Set(['K', 'A'])} />));
    const e = tileEnterings();
    expect(e).toHaveLength(4);
    e.forEach((x) => expect(x).toMatchObject(FADE));
  });

  it('gives no animation to the win screen tiles or auto-revealed ones, in either mode', async () => {
    for (const reduced of [false, true]) {
      mockReduced = reduced;
      const { unmount } = await render(wrap(<Tiles {...props} shown="all" />));
      expect(tileEnterings().filter(Boolean)).toHaveLength(0);
      await unmount();
      const auto = await render(wrap(<Tiles answer="A 1-B" maxWidth={340} shown={new Set()} />));
      expect(tileEnterings().filter(Boolean)).toHaveLength(0);
      await auto.unmount();
    }
  });

  it('switches form on a re-render when the setting changes', async () => {
    const view = await render(wrap(<Tiles {...props} shown={new Set(['K'])} />));
    expect(tileEnterings()[0]).toMatchObject(POP);
    mockReduced = true;
    await view.rerender(wrap(<Tiles {...props} shown={new Set(['K'])} />));
    expect(tileEnterings()[0]).toMatchObject(FADE);
  });

  it('shows the same letters and labels in both modes', async () => {
    const shown = new Set(['K', 'O']);
    const texts: string[][] = [];
    const labels: (string | undefined)[] = [];
    for (const reduced of [false, true]) {
      mockReduced = reduced;
      const { unmount } = await render(wrap(<Tiles {...props} shown={shown} />));
      texts.push(hosts().filter((n) => n.type === 'Text').map(textOf));
      labels.push(screen.getByLabelText(/K O/).props.accessibilityLabel);
      await unmount();
    }
    expect(texts[0]).toEqual(texts[1]);
    expect(labels[0]).toBe(labels[1]);
  });
});

describe('Stamp', () => {
  const stamp = <Stamp text="HIT!" color="#c00" bg="#fff" size={34} rotate={-6} placement="bottom" />;
  const stampProp = () => tileEnterings()[0];

  it('drops when reduce motion is off', async () => {
    await render(wrap(stamp));
    expect(stampProp()).toMatchObject(DROP);
  });

  it('fades when reduce motion is on', async () => {
    mockReduced = true;
    await render(wrap(stamp));
    expect(stampProp()).toMatchObject(FADE);
  });

  it('shows the same text and ignores touches in both modes', async () => {
    for (const reduced of [false, true]) {
      mockReduced = reduced;
      const { unmount } = await render(wrap(stamp));
      expect(screen.getByText('HIT!')).toBeTruthy();
      expect(hosts().some((n) => n.props.pointerEvents === 'none')).toBe(true);
      await unmount();
    }
  });
});
